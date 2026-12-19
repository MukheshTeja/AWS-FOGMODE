# Rail Relay

A family on a late train may reach the junction before the onward train leaves and still miss it. The departure board does not account for a platform change, luggage or the age of the last update.

Rail Relay compares both trains’ estimates against the time the passenger needs to transfer. It explains the margin in minutes and searches for an alternative that the passenger can actually reach. A delayed onward train can restore the connection. When data becomes too old, the app withdraws the estimate.

Try the New Delhi–Kanpur–Lucknow simulation. A 26-minute cushion becomes a 15-minute shortfall in the fog scenario. The passenger can monitor a later train without touching any reservations.

The local demo runs end to end. A separate public train lookup was tested with irctc.dev. The AWS template connects a React frontend on Amplify to API Gateway, Python Lambda, EventBridge, DynamoDB and an optional single-recipient SNS alert. Cloud deployment and email receipt still need verification. The timetable and weather scenarios are illustrative, and the scores are uncalibrated.

Developed with OpenAI Codex and Anthropic Claude Code, plus OpenAI ImageGen for illustrations. See the README for the recording script, attribution and technical details. This is a draft for the team to review before submission.
