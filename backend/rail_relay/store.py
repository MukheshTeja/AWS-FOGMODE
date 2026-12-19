"""Compare-and-swap document store for small, isolated demo workspaces."""

import json
import os
import sqlite3
from contextlib import closing
from datetime import date, datetime
from pathlib import Path

from fastapi import HTTPException

TABLE = os.getenv("RAIL_RELAY_TABLE", os.getenv("FOG_TABLE"))


def table():
    import boto3

    return boto3.resource("dynamodb").Table(TABLE)


def db():
    path = os.getenv("RAIL_RELAY_DB", os.getenv("FOG_DB"))
    if path is None:
        path = "rail-relay.db"
        if not Path(path).exists() and Path("fog.db").is_file():
            path = "fog.db"
    c = sqlite3.connect(path)
    c.execute(
        "CREATE TABLE IF NOT EXISTS docs (id TEXT PRIMARY KEY, rev INTEGER, body TEXT)"
    )
    return c


def read(key):
    if TABLE:
        row = table().get_item(Key={"id": key}, ConsistentRead=True).get("Item")
        return (int(row["rev"]), json.loads(row["body"])) if row else (0, {})
    with closing(db()) as c:
        row = c.execute("SELECT rev,body FROM docs WHERE id=?", (key,)).fetchone()
        return (row[0], json.loads(row[1])) if row else (0, {})


def save(key, rev, data):
    body = json.dumps(data, separators=(",", ":"))
    if TABLE:
        t = table()
        item = {"id": key, "rev": rev + 1, "body": body}
        if "expires" in data:
            item["expires"] = data["expires"]
        if data.get("due"):
            item.update(bucket="active", due=data["due"])
        try:
            kwargs = (
                {
                    "ConditionExpression": "rev = :r",
                    "ExpressionAttributeValues": {":r": rev},
                }
                if rev
                else {"ConditionExpression": "attribute_not_exists(id)"}
            )
            t.put_item(Item=item, **kwargs)
            return
        except t.meta.client.exceptions.ConditionalCheckFailedException:
            pass
    else:
        with closing(db()) as c, c:
            result = (
                c.execute(
                    "UPDATE docs SET rev=rev+1,body=? WHERE id=? AND rev=?",
                    (body, key, rev),
                )
                if rev
                else c.execute("INSERT OR IGNORE INTO docs VALUES (?,1,?)", (key, body))
            )
            if result.rowcount:
                return
    raise HTTPException(409, "State changed. Refresh and try again.")


def due_keys(timestamp):
    if TABLE:
        from boto3.dynamodb.conditions import Key

        return [
            row["id"]
            for row in table().query(
                IndexName="Due",
                KeyConditionExpression=Key("bucket").eq("active")
                & Key("due").lte(timestamp),
                Limit=50,
            )["Items"]
        ]
    with closing(db()) as c:
        return [
            row[0]
            for row in c.execute(
                "SELECT id FROM docs WHERE json_extract(body,'$.due')<=? LIMIT 50",
                (timestamp,),
            )
        ]


# Train/date index: one small item per (journey, train run) so weather and train
# events can find the journeys that ride a given train on a given day.
def db_watch():
    c = db()
    c.execute(
        "CREATE TABLE IF NOT EXISTS watches (owner TEXT, jid TEXT, train TEXT,"
        " day TEXT, PRIMARY KEY (owner, jid, train, day))"
    )
    return c


def watch_id(owner, jid, train, day):
    return f"watch#{train}@{day}#{owner}#{jid}"


def watch(owner, jid, train, day):
    if TABLE:
        expires = (
            int(
                datetime.combine(
                    date.fromisoformat(day), datetime.min.time()
                ).timestamp()
            )
            + 3 * 86400
        )
        table().put_item(
            Item={
                "id": watch_id(owner, jid, train, day),
                "train": train,
                "day": day,
                "owner": owner,
                "jid": jid,
                "expires": expires,
            }
        )
        return
    with closing(db_watch()) as c, c:
        c.execute(
            "INSERT OR IGNORE INTO watches VALUES (?,?,?,?)", (owner, jid, train, day)
        )


def unwatch(owner, jid, train, day):
    if TABLE:
        table().delete_item(Key={"id": watch_id(owner, jid, train, day)})
        return
    with closing(db_watch()) as c, c:
        c.execute(
            "DELETE FROM watches WHERE owner=? AND jid=? AND train=? AND day=?",
            (owner, jid, train, day),
        )


def watchers(train, day):
    if TABLE:
        from boto3.dynamodb.conditions import Key

        rows = table().query(
            IndexName="TrainDay",
            KeyConditionExpression=Key("train").eq(train) & Key("day").eq(day),
            Limit=100,
        )["Items"]
        return [(r["owner"], r["jid"]) for r in rows]
    with closing(db_watch()) as c:
        return c.execute(
            "SELECT owner, jid FROM watches WHERE train=? AND day=? LIMIT 100",
            (train, day),
        ).fetchall()
