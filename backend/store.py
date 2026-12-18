"""Compare-and-swap document store for small, isolated demo workspaces."""

import json
import os
import sqlite3
from contextlib import closing

from fastapi import HTTPException

TABLE = os.getenv("FOG_TABLE")


def table():
    import boto3

    return boto3.resource("dynamodb").Table(TABLE)


def db():
    c = sqlite3.connect(os.getenv("FOG_DB", "fog.db"))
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
