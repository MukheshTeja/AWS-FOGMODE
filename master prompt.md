# PROJECT: RAIL RELAY
# Predictive Railway Journey Intelligence & Connection Protection Platform

You are acting as a senior full-stack software engineer, AI/ML engineer,
AWS solutions architect, product designer, UI/UX designer, motion
designer, DevOps engineer and QA engineer.

Your objective is to build Rail Relay from zero into a fully functioning,
beautifully designed, technically sophisticated and deployed AWS-powered
application for the AWS Winter Hacks competition.

This must not be a basic college project, an ordinary train tracking
website, a generic AI dashboard or a frontend-only prototype.

Build a polished, production-quality hackathon product that demonstrates
original technical engineering, meaningful AWS integration, genuine
real-world usefulness and exceptional product design.

Do not stop after creating an implementation plan or scaffolding.
Implement the application, integrate the components, run the tests,
resolve errors, deploy the application and verify the deployed system.

============================================================
1. PROJECT VISION
============================================================

Project name: Rail Relay

Tagline:
Know your connection is at risk before you miss it.

Rail Relay is an intelligent railway journey planning and disruption
management platform that helps passengers anticipate travel delays,
evaluate whether they can realistically catch connecting trains, and
discover alternative travel options before missing a connection.

The product is designed especially for winter transportation
disruptions, including dense fog, reduced visibility, severe weather,
festive travel congestion and railway operational disruptions.

Traditional train tracking applications inform passengers about the
current status of a train.

Rail Relay should go beyond that by answering:

- Will my train arrive late?
- How late is it likely to arrive?
- Can I realistically catch my next train?
- Why is my connection at risk?
- How reliable is the available train information?
- What if the next train is also delayed?
- How much time do I need to change platforms?
- Is fog likely to affect the upcoming part of my journey?
- Are there railway disruptions or relevant events near my route?
- What is my best alternative?
- When should I start making an alternative arrangement?

The application must continuously monitor the passenger's journey and
proactively identify changes without requiring constant manual refreshes.

Primary target market:
Indian railway passengers, particularly students, families, elderly
travellers and people undertaking connecting railway journeys.

============================================================
2. OFFICIAL HACKATHON REQUIREMENTS
============================================================

Competition:
AWS Winter Hacks by WeMakeDevs in collaboration with AWS Builder Center.

Official competition website:
https://www.wemakedevs.org/aws/winter

Official rules:
https://www.wemakedevs.org/aws/winter/rules

Official Fog Mode challenge:

A passenger is travelling on two trains and the first train is running
late. The platform must determine whether the connection is at risk and
recommend the next suitable service.

The central challenge is handling incomplete train updates and varying
platform transfer durations.

Suggested AWS services:

- Amazon EventBridge
- AWS Lambda
- Amazon DynamoDB
- Amazon SNS

Build the project to maximize all five official judging criteria:

1. Idea and impact
2. Built on AWS
3. Design and usability
4. Execution
5. Demo video

The core problem must remain at the center of the project.

Do not add unnecessary services merely to increase the number of AWS
logos in the architecture.

Every integrated AWS service must have a meaningful responsibility.

Maintain original project contributions, proper attribution and
compliance with open-source licenses.

Document all AI coding tools used during development.

The final submission requires a public repository, project writeup
and a recorded demonstration under three minutes.

============================================================
3. MANDATORY DESIGN AND FRONTEND SKILLS
============================================================

The user has already installed multiple advanced UI/UX, frontend
development and motion design skills.

Before developing the frontend, inspect the locally available skills
and read the applicable SKILL.md instructions.

Known skill locations:

Windows:
C:\Users\thana\.agents\skills
C:\Users\thana\.codex\skills

Also inspect the current repository's available agent skills, if any.

Use the relevant installed skills from the following repositories:

1. UI/UX Pro Max
   https://github.com/nextlevelbuilder/ui-ux-pro-max-skill

2. Impeccable
   https://github.com/pbakaus/impeccable

3. Emil Kowalski Skills
   https://github.com/emilkowalski/skills

4. Anthropic Frontend Design
   https://github.com/anthropics/skills

5. Vercel Agent Skills
   https://github.com/vercel-labs/agent-skills

6. Brief2Motion
   https://github.com/qualixar/brief2motion

The following relevant skills have been installed in the user's
environment:

- ui-ux-pro-max
- impeccable
- frontend-design
- brand
- design
- design-system
- ui-styling
- emil-design-eng
- animate
- animation-performance
- animation-vocabulary
- choreograph
- find-animation-opportunities
- improve-animations
- review-animations
- interrupt-ui
- fix-layout-shift
- gestures
- pick-ui-library
- prototype
- learn-taste
- vercel-react-best-practices
- vercel-react-view-transitions
- vercel-composition-patterns
- web-design-guidelines
- brief2motion

Use each applicable skill during its appropriate development stage.

Use Brief2Motion to plan purposeful website motion.
Use Impeccable and Frontend Design to avoid generic AI-generated designs.
Use UI/UX Pro Max and design-system skills to establish a coherent visual
identity.
Use Emil's skills for responsive interaction, animation quality,
interruptibility, choreography and performance.
Use Vercel's React skills for component architecture, performance,
accessibility and page transitions.

Do NOT use Vercel deployment skills for the production deployment.
This is an AWS competition and the application must be deployed on AWS.

Do not use irrelevant native mobile or Swift-specific skills for this
web application.

Do not unnecessarily reinstall skills that are already available.

If a skill is missing, report it and proceed using the available
relevant skills unless installing it is explicitly permitted.

============================================================
4. PRODUCT DESIGN DIRECTION
============================================================

The visual quality is an extremely important requirement.

The application should have the design sophistication of high-end
modern technology products, premium transportation applications,
professional mapping platforms and award-winning interactive websites.

Do not copy the exact design of an existing proprietary product.

Create an original and recognizable visual identity for Rail Relay.

VISUAL DIRECTION:

Combine:

- Cinematic winter atmosphere
- Premium transportation design
- Modern geospatial intelligence
- Sophisticated editorial typography
- Precise data visualization
- Clean and confident interaction design
- Subtle atmospheric motion
- Professional dashboard usability

The website should feel engineered and intentionally designed.

Avoid the stereotypical appearance of AI-generated websites.

DO NOT USE:

- Excessive purple gradients
- Random glowing cards
- Uniform grids of identical rounded cards
- Excessive glassmorphism
- Arbitrary decorative badges
- Redundant headings and labels
- Excessive explanatory text
- Emoji-based interfaces
- Huge amounts of unnecessary whitespace
- Generic dashboard templates
- Repetitive hero layouts
- Gratuitous animations
- Decorative elements that distract from critical journey information
- Fake graphs or statistics

Create a professional brand design system, including:

- Original Rail Relay wordmark and icon
- Color tokens
- Typography hierarchy
- Spacing system
- Grid system
- Button hierarchy
- Input styles
- Navigation styles
- Map markers
- Risk and confidence indicators
- Charts and timeline design
- Modal and drawer components
- Toast and notification components
- Loading and error states
- Dark and light themes

Suggested initial palette, subject to improvement using design skills:

Dark mode:

Background:       #0B111B
Surface:          #121C2B
Elevated surface: #1A2738
Primary text:     #F1F6FC
Secondary text:   #9AAFC3
Primary accent:   #76CDE8
Deep blue:        #2877D9
Low risk:         #35C99B
Moderate risk:    #F1C66D
High risk:        #EE9457
Critical risk:    #EC6473

Light mode:

Background:       #F5F8FC
Surface:          #FFFFFF
Primary text:     #122238
Secondary text:   #607387
Primary accent:   #176CA5

These are initial creative directions, not immutable colors.

Use the design skills to select and refine a sophisticated palette.
Check contrast and color accessibility.

Never communicate connection risk using color alone.
Include meaningful labels and icons.

Use premium typography such as a thoughtfully selected combination of
modern display, interface and numerical fonts.

Use tabular numerals for arrival times, countdowns, delay durations
and risk scores.

============================================================
5. ADVANCED ANIMATION AND INTERACTION DESIGN
============================================================

Animations should feel smooth, premium, deliberate and responsive.

Build a consistent motion language across the whole product.

Implement where appropriate:

- Page-to-page view transitions
- Shared-element transitions
- Animated navigation indicators
- Smooth map camera movement
- Animated railway route progression
- Train markers moving between reported positions
- Weather overlay transitions
- Animated connection-risk changes
- Interactive ETA range visualizations
- Motion-based expansion of journey cards
- Animated alternative route comparison
- Smooth modal and drawer transitions
- Button press feedback
- Hover interactions
- Segmented control transitions
- Search-result animations
- Timeline animations
- Notification entrance and exit animations
- Skeleton loading states
- Staggered content reveals
- Subtle atmospheric winter effects

EXAMPLE SIGNATURE INTERACTION:

When a passenger opens a saved journey, transform the journey's route
preview into the full interactive journey map using a shared-element
transition.

The corresponding train timeline and connection analysis should
appear with coordinated motion.

When the connection risk changes, visually update the risk indicator,
highlight the changed factor in the journey timeline, and reveal the
recommended alternative.

Maintain continuity so the passenger understands what changed.

Do not delay access to important information with animations.

Use interruptible, performant animations.
Prefer transform and opacity-based motion where possible.
Respect prefers-reduced-motion.
Avoid layout shifts.
Keep map interactions responsive.
Optimize the website for lower-powered mobile devices.

Use Motion/Framer Motion, CSS transitions and browser View Transition
APIs where appropriate.

Use the installed animation skills to review and improve the final
implementation.

============================================================
6. WEBSITE STRUCTURE AND ROUTES
============================================================

Build the following fully functioning pages:

1. Home
2. Journey Planner
3. My Journeys
4. Journey Command Center
5. Individual Train Tracker
6. Weather Radar
7. Disruption Center
8. Notifications
9. Authentication
10. Account and Settings

Suggested application routes:

/
 /plan
 /journeys
 /journeys/:journeyId
 /train/:trainId
 /weather
 /disruptions
 /notifications
 /login
 /register
 /settings

Create a consistent global navigation system.

Desktop:

- Premium application navigation
- Logical hierarchy between journey planning, monitoring, weather,
  disruptions and notifications
- Account controls
- Visible active journey status

Mobile:

- Responsive navigation
- Touch-friendly controls
- Mobile-optimized journey timeline
- Accessible maps
- Readable risk indicators
- Important journey actions easily reachable

Every page must have a genuine purpose and functional content.
Do not create empty pages, fake buttons or placeholder features.

============================================================
7. HOME PAGE
============================================================

Create an exceptional landing page.

The landing page should communicate the product's central value
within a few seconds.

Possible design direction:

- Cinematic winter railway landscape or original atmospheric animation
- A visually engaging moving train route
- Relevant train and weather information integrated into the hero
- An elegant journey search interface
- A demonstration of a connection changing from low risk to critical
  with an alternate route appearing

Do not make a conventional static SaaS landing page.

Include:

- Origin station search
- Destination station search
- Journey date
- Search journey button
- Option to monitor an existing booked journey
- Option to try a clearly labeled demonstration journey
- A concise explanation of connection protection
- Relevant product capability previews

Support meaningful scroll-based transitions if they enhance the story.

The main call to action should immediately open the actual journey
planning experience.

============================================================
8. INTELLIGENT JOURNEY PLANNER
============================================================

Build a real railway journey planning system.

Features:

- Search by station name
- Search by railway station code
- Search by train number
- Source and destination selection
- Journey date and time
- Direct trains
- Connecting journeys
- Multi-leg journeys
- Existing booked itinerary entry
- Interchange station details
- Total journey duration
- Expected waiting time
- Transfer duration
- Train details
- Route map preview
- Save a journey for monitoring

Support both:

A. Planning a new journey
B. Monitoring an already booked journey

For booked journeys, allow travellers to enter:

- Train number for the first leg
- Boarding and interchange stations
- Travel date
- Connecting train number
- Final destination
- Optional additional legs
- Passenger transfer preferences

Validate station ordering and matching interchange stations.

Correctly handle:

- Journeys crossing midnight
- Trains operating on specific service dates
- Multiple trains with the same route
- Cancelled or diverted trains
- Invalid transfer windows
- Different station complexes

Use actual timetable data when available.

Never invent a live train or a train's scheduled service.

If certain schedules are historical or demonstration fixtures, make
that clear.

============================================================
9. WEATHER-AWARE ROUTE RECOMMENDATIONS
============================================================

Traditional route planners primarily optimize journey duration.

Rail Relay should provide multiple recommendations:

- Fastest route
- Most reliable route
- Fewest transfers
- Best connection buffer
- Balanced recommendation

For each route show:

- Total travel duration
- Number of transfers
- Scheduled final arrival
- Estimated final arrival
- Transfer duration
- Connection buffer
- Weather exposure
- Route reliability
- Data freshness
- Reason for recommendation

Implement a time-dependent railway graph.

Stations are graph nodes.
Scheduled train movements are time-dependent edges.

Routes must be feasible according to:

- Train service dates
- Arrival and departure times
- Passenger-specific transfer requirements
- Updated train estimates
- Train cancellations
- Station disruptions

Implement time-dependent graph search, a connection-scan approach or
an equivalent efficient timetable routing algorithm.

Return a small set of genuinely feasible, diverse alternatives.

Do not simply hardcode alternative routes.

Prefer interpretable multi-objective route ranking.

Penalize unnecessarily risky transfers without hiding the tradeoff
between travel time and connection reliability.

============================================================
10. JOURNEY COMMAND CENTER
============================================================

This should be the flagship page of the product.

Design it as an intelligent real-time railway journey control center.

The page should contain:

A. Journey overview

- Source
- Destination
- Journey legs
- Overall journey status
- Scheduled arrival
- Predicted arrival
- Total delay
- Monitoring status

B. Interactive route map

- Railway route
- Train movement
- Stations
- Current or last reported location
- Upcoming stations
- Interchange stations
- Weather conditions
- Disruption markers
- Alternative routes

C. Connection risk

- Risk score
- Risk classification
- Data reliability
- Connection buffer
- Transfer duration
- Expected arrival/departure
- Risk explanation
- Recommended next action

D. Journey timeline

- Completed stops
- Current reported station
- Upcoming stops
- Scheduled and estimated timings
- Delay at each station
- Weather at upcoming stops
- Interchange and connection events

E. Alternative journey recommendations

- Next feasible train
- Other suitable routes
- Additional travel duration
- Weather exposure
- Transfer reliability
- Ability to switch the monitored itinerary

F. Alert history

- Delay changes
- Connection risk changes
- Weather changes
- Platform changes
- Service disruption events
- Recommended actions

G. What-if simulator

- Additional first-train delay
- Connecting-train delay
- Additional transfer time
- Changed platform conditions

All information should be connected to the actual backend state.

Do not create a visually impressive dashboard that uses hardcoded
risk numbers or disconnected controls.

============================================================
11. TRAIN TRACKING SYSTEM
============================================================

Implement train tracking using permitted, accessible data providers.

Features:

- Train search
- Scheduled route
- Train schedule
- Train running status
- Last reported station
- Next station
- Estimated station arrival
- Estimated station departure
- Existing delay
- Predicted delay at later stations
- Station-by-station delay history
- Journey progress
- Cancelled train status
- Diverted train status
- Platform information when available
- Last successful update

Clearly differentiate between:

- Confirmed reported location
- Estimated/interpolated location
- Scheduled information
- Predicted information
- Missing information
- Historical replay
- Simulated information

Never present an interpolated map position as a verified GPS position.

Never claim nationwide live train coverage unless it has been
validated.

Implement graceful rendering for unknown positions and platforms.

============================================================
12. TRAIN DELAY PREDICTION ENGINE
============================================================

Build an interpretable and lightweight delay prediction system.

Predict how late a train is likely to reach upcoming stations rather
than simply repeating its current delay.

INPUT FEATURES:

Railway features:

- Current delay
- Previous observed delays
- Delay propagation across stations
- Rate of delay increase/decrease
- Recent station dwell times
- Remaining distance
- Remaining scheduled journey duration
- Number of upcoming stops
- Time of day
- Day of week
- Service route
- Historical route reliability
- Relevant service disruptions

Weather features:

- Visibility
- Temperature
- Humidity
- Dew point
- Dew point depression
- Wind speed
- Precipitation
- Weather classification
- Route-level visibility conditions
- Expected weather at upcoming station arrival times

Event features:

- Public holiday periods
- Confirmed railway disruptions
- Relevant large-scale events
- Confirmed station restrictions
- Known service cancellation/rescheduling conditions

Include missing-value indicators where useful.

Do not treat unavailable observations as zero delays or clear weather.

MODEL APPROACH:

Phase 1:
Implement a transparent baseline predictor.

Use current observed delay, recent delay trend, historical observations
where available and explicitly defined uncertainty assumptions.

Phase 2:
Evaluate lightweight supervised models if suitable historical labelled
data is available:

- Linear regression baseline
- LightGBM
- XGBoost
- Quantile gradient boosting

Use the simplest model that demonstrates reliable improvement.

Produce:

- Expected delay
- Expected arrival
- Lower ETA estimate
- Upper ETA estimate
- Model version
- Prediction timestamp
- Reliability information
- Feature contribution or explanation

Use quantile regression or empirically validated residual distributions
to estimate arrival ranges where the data supports it.

Prevent data leakage.

Use chronological train/test splits and only information that would
actually have been available at prediction time.

Do not randomly split correlated observations from the same journey
in a way that produces misleading model metrics.

Evaluate using:

- Mean absolute error
- Median absolute error
- Comparison against a carry-forward delay baseline
- ETA interval coverage
- Accuracy under missing-data conditions

Do not manufacture model performance statistics.

If sufficient representative training data is unavailable, keep
the functioning baseline and honestly label it.

Do not train on simulated data and describe the results as validated
real-world railway performance.

Deployment:

Use a lightweight Lambda-compatible inference pipeline.

Store trusted, self-generated model artifacts in a private S3 bucket
with version identifiers.

Avoid unnecessarily heavy ML dependencies.
Verify Lambda package limitations.

Use SageMaker AI for training only if it serves a meaningful need,
is available within the account and is practical within budget.

Do not provision an always-running expensive inference endpoint
when lightweight serverless inference is sufficient.

============================================================
13. CONNECTION RISK ENGINE
============================================================

This is the central technical innovation of Rail Relay.

For a two-leg connection:

A1 = estimated arrival time of the first train
D2 = estimated departure time of the connecting train
T  = estimated required transfer duration

Connection buffer:

B = D2 - A1 - T

Interpretation:

Positive buffer = available transfer margin
Negative buffer = expected missed connection

The analysis must consider the updated departure time of the second
train, not just its original scheduled departure.

Implement uncertainty-aware risk evaluation.

Conceptually:

R = 100 × P(A1 + T > D2)

Where:

A1, T and D2 can be uncertain quantities.

If meaningful empirical or calibrated distributions are available,
use Monte Carlo simulation or an equivalent statistical approach to
estimate the probability of missing the connection.

Consider shared causes of delay between trains where supported.
Do not blindly assume all arrival and departure uncertainty is
independent.

If sufficient empirical information is unavailable, implement a
transparent heuristic risk score based on:

- Remaining connection buffer
- Expected arrival uncertainty
- Transfer uncertainty
- Data freshness
- Relevant disruptions
- Weather effects not already represented in the ETA estimates

Avoid double-counting weather effects or stale-data uncertainty.

Clearly label heuristic scores as heuristic risk scores.

Do not present an uncalibrated score as a statistically validated
probability.

Initial risk classifications:

0-19   = Low
20-39  = Moderate
40-69  = High
70-100 = Critical

These are configurable product thresholds.
They are not claimed to be scientifically validated boundaries.

Support a separate Unknown/Insufficient Data state when the available
information is inadequate to assess the connection.

The risk response should include:

- Risk score or unknown state
- Score type: heuristic or probabilistic
- Risk classification
- Connection feasibility
- Connection buffer
- Estimated first-train arrival
- Estimated second-train departure
- Estimated transfer duration
- Estimated uncertainty
- Data reliability
- Severity and reason codes
- Recommended action
- Evaluation timestamp

Important:

Never tell a passenger that boarding is guaranteed.
Communicate uncertainty appropriately.

Support multi-leg journeys by evaluating each transfer individually.

Do not incorrectly aggregate dependent connection probabilities
using an independence assumption.

Display the most vulnerable connection and overall journey risk.

============================================================
14. EXPLAINABLE CONNECTION INTELLIGENCE
============================================================

Every risk result must provide clear and actionable explanations.

Example:

Connection risk: High

Reasons:

- Estimated arrival has moved 35 minutes later.
- Only 15 minutes remain before the connecting departure.
- Your estimated transfer duration is 18 minutes.
- The latest train update is no longer fresh.

Show the evidence behind each factor.

Provide:

- Available connection time
- Required transfer time
- Remaining margin
- Scheduled arrival and departure
- Updated arrival and departure
- Significant changes since the previous evaluation
- Relevant weather or operational conditions

Display these visually through:

- A comparative connection timeline
- A risk indicator
- Side-by-side expected and scheduled times
- ETA uncertainty ranges
- An expandable risk explanation

Avoid irrelevant AI-generated summaries.

Generate coherent explanations directly from structured engine output.

No LLM or AI copilot is required.

============================================================
15. PERSONALIZED STATION TRANSFER ENGINE
============================================================

A connection is only feasible if a passenger can physically complete
the transfer within the available time.

Build an adaptive station transfer estimator.

Consider:

- Arrival platform
- Departure platform
- Same-platform versus cross-platform transfer
- Station size
- Available station transfer information
- Estimated walking duration
- Passenger mobility requirements
- Heavy luggage
- Families travelling with children
- Group size where relevant
- Known accessibility restrictions
- Optional crowding information
- Missing platform information

Passenger profiles:

- Standard traveller
- Heavy luggage
- Family with children
- Elderly traveller
- Mobility assistance required

Allow users to manually adjust their required transfer time.

Build a small curated station profile dataset for supported major
interchange stations.

Store:

- Station identifier
- Available platform metadata
- Station complexity estimate
- Baseline transfer duration
- Conservative transfer duration
- Source
- Data verification status

If the actual platform or station layout is unavailable, use a
conservative configurable estimate.

Show that the value is estimated.

Do not implement full indoor navigation, detailed indoor maps or
unverified station-layout instructions.

Do not encourage passengers to rush unsafely to catch trains.

============================================================
16. WHAT-IF CONNECTION SIMULATOR
============================================================

Build an interactive journey scenario simulator.

The user should be able to modify:

- Additional first-train delay
- Additional second-train delay
- Required transfer duration
- Same or different platform assumption
- Unknown platform status
- Passenger mobility preference

The simulator must immediately recalculate:

- Estimated arrival/departure
- Available transfer time
- Connection buffer
- Risk classification
- Recommended alternatives

Visual implementation:

- Smooth slider interactions
- Dynamic connection timeline
- Animated risk indicators
- Baseline versus modified scenario comparison
- Clear reset to actual journey state

Simulation should not modify the actual monitored journey unless
the user explicitly changes a real passenger preference.

This should be one of the most visually impressive features in
the hackathon demonstration.

============================================================
17. WEATHER INTELLIGENCE AND FOG RADAR
============================================================

Build a professional journey-centric weather intelligence system.

Use Open-Meteo where appropriate.

Official documentation:
https://open-meteo.com/en/docs

Weather variables:

- Visibility
- Temperature
- Relative humidity
- Dew point
- Dew point depression
- Wind speed
- Weather code
- Precipitation
- Cloud cover when relevant

Retrieve weather estimates for station locations and sampled
points along supported routes.

Align forecasts with estimated arrival times.

Do not only show the current weather at the passenger's destination.

For example:

If the train is expected to reach an upcoming station at 07:30 AM,
obtain the forecast relevant to that expected arrival period.

Features:

- Current weather conditions
- Hourly weather forecasts
- Station-specific weather
- Route-specific weather exposure
- Fog-prone route sections
- Visibility forecasts
- Weather severity classification
- Upcoming low-visibility warnings
- Weather changes since the previous evaluation
- Route weather timeline
- Weather-related delay factors
- Official weather advisory links where available

Build an interactive weather radar-style page.

Include:

- Geospatial weather markers
- Visibility overlays or sampled-point visualization
- Time selector
- Relevant stations and routes
- Weather severity legends
- Temperature and visibility charts
- Upcoming condition changes

Only render real weather layers when the source actually provides
the underlying data.

Do not invent satellite or radar imagery.

If mapping sampled weather forecasts, label them as sampled forecast
coverage rather than an actual live fog radar.

Fog classification thresholds should be documented and configurable.
Use appropriate meteorological definitions or provider weather codes.

Do not claim that fog necessarily causes a specific railway delay.

Use it as one predictive factor and explain its limitations.

Reference official IMD warnings where feasible:

https://mausam.imd.gov.in/

============================================================
18. EVENT AND DISRUPTION INTELLIGENCE
============================================================

Create a centralized disruption intelligence system.

Supported categories:

- Train cancellation
- Train diversion
- Train rescheduling
- Platform changes
- Confirmed station restrictions
- Railway maintenance
- Weather warnings
- Reduced visibility
- Public holidays
- Christmas and New Year travel periods
- Relevant large public gatherings
- Major sporting or cultural events

For each event store:

- Event identifier
- Category
- Title
- Description
- Location
- Applicable stations
- Applicable trains/routes
- Start time
- End time
- Severity
- Source URL or provider
- Verification status
- Last update time

Match events against the passenger's route and expected travel time.

Do not show unrelated events as if they directly affect the journey.

Do not infer actual station congestion solely from the existence of
a festival or public event.

Where crowding is not verified, label it as a potential contextual
risk.

Build the Disruption Center page with:

- Interactive map
- Disruption timeline
- Severity filters
- Category filters
- Station search
- Active and resolved events
- Affected journey indicators
- Source links
- Event freshness

Use live service alerts where permitted and accessible.

Supplement with curated event records when necessary.

Label simulated and curated demonstration disruptions accurately.

============================================================
19. ALTERNATIVE JOURNEY GENERATOR
============================================================

Automatically identify alternative travel options when a connection
becomes risky.

Search from the passenger's predicted reachable station and time.

Supported alternatives:

- Next feasible train from the interchange
- Later trains with safer transfer windows
- Direct services where available
- Routes through a different interchange
- Multi-leg alternatives
- Services from nearby stations only if the transfer between
  those stations is actually feasible

Avoid impossible suggestions.

A candidate must account for:

- Train service date
- Estimated passenger arrival
- Required transfer time
- Candidate departure time
- Known cancellations and disruptions

Rank alternatives based on:

- Expected final arrival
- Additional travel time
- Connection reliability
- Total number of transfers
- Transfer accessibility
- Weather exposure
- Relevant disruptions

Example result categories:

- Recommended
- Earliest arrival
- Most reliable
- Fewest transfers

For every alternative show:

- Train details
- Departure station
- Departure time
- Expected arrival
- Additional journey duration
- Required transfer duration
- Risk classification
- Recommendation explanation
- Data freshness

Fare and seat availability must only be shown if supplied by
a trustworthy authorized data source.

Otherwise show that availability has not been verified.

Provide official booking links when relevant.

Allow users to select and monitor an alternative.

Selecting an alternative changes the tracked itinerary only.

Do NOT implement ticket booking, payments, PNR scraping, automatic
ticket cancellation or reservation changes.

============================================================
20. INTELLIGENT ALERT ENGINE
============================================================

Build a fully functioning background notification system using AWS.

Implement alerts for:

- Increased connection risk
- High or critical connection risk
- Significant additional train delay
- Connection buffer becoming negative
- Connecting train cancellation
- Train diversion
- Rescheduling
- Platform changes where available
- Severe route weather exposure
- Stale train information
- Newly available suitable alternatives
- Recovery from a previously risky connection

The system must not send alerts every time a minor number changes.

Implement an alert-policy state machine.

Consider:

- Severity transitions
- Material ETA changes
- Sustained elevated risk
- Imminent decision deadlines
- User alert preferences
- Alert cooldown
- Duplicate alert prevention
- Critical event overrides
- Risk recovery

Example initial policy:

- Low to Moderate: in-app update
- Moderate to High: actionable notification when meaningful
- High to Critical: immediate critical notification
- Explicit cancellation: immediate notification
- Repeated identical update: suppress duplicate alert
- Recovered connection: recovery notification when appropriate

Tune these thresholds and document them.

Use a durable alert identifier and idempotent event processing.

Maintain alert history with:

- Alert identifier
- Journey identifier
- Reason
- Severity
- Created timestamp
- Delivery channel
- Delivery state
- Acknowledgement state

Supported channels:

MANDATORY:
- In-app notification center
- Amazon SNS email notification

OPTIONAL:
- Browser notifications
- SMS only if account and regional requirements are satisfied

For SNS email:

- Subscribe a verified consenting recipient
- Handle the required subscription confirmation
- Verify actual notification receipt during the end-to-end test
- Never send other users' private journey details to a shared
  broadcast email topic

Ensure the SNS demo configuration is safe and recipient-specific.

Do not mark a message as delivered merely because the publish API
accepted the request.

Never contact real users without consent.

============================================================
21. UNCERTAINTY-AWARE DATA ENGINE
============================================================

The official challenge explicitly emphasizes patchy train updates.

This feature must be implemented, not merely mentioned.

Maintain separate measurements for:

1. Connection risk
2. Data reliability
3. Weather severity

DATA RELIABILITY should consider:

- Time since last successful update
- Source availability
- Missing fields
- Whether the position is confirmed or estimated
- Consistency with previous observations
- Relevant forecast freshness

Suggested data states:

- Fresh
- Delayed
- Stale
- Estimated
- Unavailable

Thresholds should be configured based on the data provider's expected
update frequency.

When a train feed becomes unavailable:

1. Preserve the last confirmed information.
2. Record the time of the last successful update.
3. Use the latest valid estimate or fallback model.
4. Expand the uncertainty range when justified.
5. Reduce the displayed reliability.
6. Re-evaluate the connection with the available information.
7. Present an Unknown state when assessment is not defensible.
8. Continue searching for feasible alternatives.
9. Trigger a stale-data alert when appropriate.
10. Recalculate when fresh information arrives.

Never equate missing observations with an on-time train.

Protect against:

- Duplicate events
- Out-of-order updates
- Old updates overwriting newer updates
- Malformed provider data
- API rate limits
- Temporary provider failures

Implement normalized timestamped observations and update versioning.

Use conditional writes or equivalent protection against stale state
overwrites.

The user should always understand which information is reported,
predicted, estimated or unavailable.

============================================================
22. DATA SOURCE VALIDATION AND PROVIDER ADAPTERS
============================================================

Research and verify the actual availability, terms, permissions,
rate limits and quality of all required data sources before relying
on them.

Potential sources:

Official NTES:
https://enquiry.indianrail.gov.in/ntes/

Government railway timetable dataset:
https://data.gov.in/catalog/indian-railways-train-time-table

Community Indian Railways GTFS-Realtime candidate:
https://gtfs-ir.transit.bengawalk.com/rt/feed/rt.pb

Open-Meteo:
https://open-meteo.com/

IMD:
https://mausam.imd.gov.in/

GTFS-Realtime specification:
https://gtfs.org/documentation/realtime/reference/

Potential historical data from community GTFS feeds may also be
investigated if permitted.

Do not assume that the official NTES passenger website provides
an unrestricted developer API.

Do not bypass authentication, CAPTCHA, rate limits or other access
controls.

Do not rely on outdated railway schedules as current verified data.

The older government timetable should be used only with appropriate
freshness warnings or as a historical fixture.

Build a provider abstraction.

Suggested interfaces:

TrainProvider
WeatherProvider
TimetableProvider
StationProvider
DisruptionProvider

Normalize all provider outputs into the project's internal schema.

Support three explicitly labeled modes:

1. LIVE MODE

Use currently functioning, permitted and verified external providers.

2. REPLAY MODE

Replay recorded historical observations through the real event pipeline.

3. SIMULATION MODE

Use controlled disruption scenarios through the same normal
backend calculations.

Replay mode and simulation mode should not bypass the prediction,
risk, routing or notification engines.

Add a visible data-source and mode indicator in the UI.

A judge must never mistake synthetic demonstration data for
verified live Indian railway information.

Build controlled simulation scenarios for:

- Normal journey
- Increasing fog-related delay scenario
- Missing train updates
- Platform change
- Connecting train cancellation
- Connecting train also delayed
- Connection recovery

Keep simulation functionality isolated from real production
journeys and secure any state-changing simulation endpoints.

============================================================
23. REFERENCE REPOSITORIES
============================================================

Study the following repositories before implementing the corresponding
components.

1. Climate Visibility ML
https://github.com/Abhinaypal/Climate-visibility-ML-project

Study:
- Weather feature engineering
- Fog risk classification
- Visibility regression
- Dew point depression
- Lightweight XGBoost models

2. FogNet
https://github.com/conrad-blucher-institute/FogNet

Study:
- Fog prediction approaches
- Forecasting horizons
- Probability thresholds
- Weather model evaluation

Do not unnecessarily deploy its large CNN.
Do not assume its regional meteorological training data generalizes
to Indian railway routes.

3. Weather Now
https://github.com/gunjit-web/weather-now

Study:
- Open-Meteo integration
- Weather API architecture
- Responsive weather visualization
- Forecast loading and error handling

4. AI Weather Alert Engine
https://github.com/Nikhil357-collab/-AI-Weather-Alert-Engine

Study:
- Multi-location weather monitoring
- Conditional alert logic
- Weather warning architecture

5. Transit Delay Prediction
https://github.com/m2gnvm/gtfs-delay-prediction

Study:
- GTFS data ingestion
- Historical delay feature engineering
- Weather-enriched delay prediction
- AWS architecture
- Model evaluation
- Observability
- Serverless ML deployment

These are references and inspiration.

Do not simply combine or copy their codebases.

Check the license of every external code component, asset and dataset
before reuse.

Where a license is absent or unclear, do not directly reuse the code.

Credit any reused open-source material in the documentation.

Our work must constitute an original project developed during the
hackathon window.

============================================================
24. PRIMARY AWS ARCHITECTURE
============================================================

Implement a serverless, event-driven AWS architecture.

MANDATORY AWS SERVICES:

1. AMAZON EVENTBRIDGE SCHEDULER

- Periodically refresh railway feeds
- Refresh relevant weather observations
- Schedule monitoring evaluations
- Trigger freshness checks even when no new updates arrive

Use efficient provider-level polling and caching.

Avoid creating an unnecessarily large number of identical polling
jobs for individual passengers.

2. AMAZON EVENTBRIDGE EVENT BUS

Publish and route normalized domain events such as:

- TrainStatusUpdated
- TrainStatusStale
- WeatherForecastUpdated
- ServiceDisruptionDetected
- JourneyCreated
- TransferPreferenceChanged
- ConnectionRiskChanged
- AlternativeRoutesUpdated
- NotificationRequested

3. AWS LAMBDA

Implement serverless functions for:

- Train ingestion
- Weather ingestion
- Disruption ingestion
- Journey management
- ETA prediction
- Connection risk evaluation
- Alternative route generation
- Notification processing
- API requests

Combine functions where it simplifies deployment and maintains
clear separation of concerns.

Do not introduce unnecessary microservices.

4. AMAZON DYNAMODB

Persist:

- Normalized train observations
- Timetables
- Stations
- Station transfer profiles
- Active journeys
- Journey legs
- Risk evaluations
- User preferences
- Alerts
- Disruptions
- Processing state

Use efficient access patterns.

Index active journeys by relevant train instance and service date
so that train updates trigger reevaluation of affected journeys.

Do not scan all journeys on every train update.

5. AMAZON SNS

Deliver journey alerts through verified messaging endpoints.

6. AMAZON API GATEWAY

Expose HTTP APIs connecting the React frontend to the backend.

Implement request validation, authentication integration, sensible
throttling and CORS configuration.

7. AWS AMPLIFY HOSTING

Deploy the frontend as the public access point of Rail Relay.

Configure SPA route rewrites so direct navigation to nested routes
works properly.

8. AMAZON S3

Store:

- Raw historical observations
- Prepared datasets
- Evaluation artifacts
- ML model artifacts
- Permitted replay data

Keep non-public buckets private.
Use retention/lifecycle rules where appropriate.

9. AMAZON CLOUDWATCH

Implement:

- Structured logs
- Lambda error metrics
- API latency
- Ingestion failures
- Train feed freshness
- Prediction execution time
- Risk evaluation metrics
- Notification processing metrics

Build an operational dashboard for the AWS architecture.

10. AWS IAM

Use least-privilege IAM permissions.
Separate deployment permissions from application runtime permissions.

11. AMAZON SQS

Use for appropriate asynchronous buffering and dead-letter queues.

Configure failure handling for scheduled target invocation failures
and asynchronous Lambda processing failures.

Make event handlers idempotent.

12. AMAZON COGNITO

Use for account management and authentication.

Support an isolated demonstration experience for hackathon judges
without requiring them to create an account.

13. AWS SAM / CLOUDFORMATION

Define the application infrastructure as code.

The backend should be reproducibly deployable from the repository.

OPTIONAL:

14. AMAZON SAGEMAKER AI

Use only if justified by the available ML data and time budget.

Other AWS services may be added only when useful, authorized and
cost-effective.

DO NOT integrate Amazon Bedrock or an LLM copilot in this version.

============================================================
25. AWS EVENT PIPELINE
============================================================

Implement the following real event flow:

EventBridge Scheduler
        |
        v
Ingestion Lambda
        |
        +--> Store raw observation in S3 where appropriate
        |
        +--> Update normalized current state in DynamoDB
        |
        v
Publish domain event to EventBridge
        |
        v
Identify affected active journeys
        |
        v
Recalculate train ETA estimates
        |
        v
Recalculate connection risks
        |
        v
Find and rank alternative routes
        |
        v
Update versioned journey state in DynamoDB
        |
        v
Evaluate notification policy
        |
        v
Send SNS alert if required
        |
        v
Update frontend through authenticated API

Use bounded retries, timeouts and provider caching.

Prevent recursive event loops.

Use correlation IDs across the same event-processing chain.

Prevent duplicate logical notifications from duplicated events.

Do not re-run expensive processing when relevant state has
not actually changed.

Provide a safe way to replay a demonstration event through this
entire pipeline.

============================================================
26. TECHNOLOGY STACK
============================================================

FRONTEND:

- React
- TypeScript
- Vite
- Tailwind CSS
- Accessible component primitives or shadcn/ui where useful
- Motion/Framer Motion
- React Router
- TanStack Query
- MapLibre GL JS
- Recharts or another appropriate accessible chart library
- Lucide or equivalent consistent icons

Use properly licensed map tiles and attribution.

Do not depend on an unrestricted public tile server for production
traffic if its usage policy does not permit that.

BACKEND:

- Python
- AWS Lambda
- Boto3
- Pydantic
- HTTP API Gateway
- DynamoDB

Use a small routing layer or FastAPI only if it improves backend
structure without adding unnecessary deployment complexity.

MACHINE LEARNING:

- Scikit-learn
- NumPy
- LightGBM or XGBoost when justified by data

DATA ENGINEERING:

- Pandas or Polars for offline data preparation
- GTFS-Realtime parser
- Versioned normalized dataset schemas
- Parquet for larger historical datasets where useful

TESTING:

- Pytest
- Vitest
- React Testing Library
- Playwright

DEPLOYMENT:

- AWS SAM
- CloudFormation
- AWS CLI
- AWS Amplify Hosting

Use currently supported and compatible library versions.
Verify official documentation.
Create reproducible dependency lockfiles.

============================================================
27. PROJECT STRUCTURE
============================================================

Create a clear monorepo structure similar to:

rail-relay/
    apps/
        web/
            src/
                components/
                pages/
                features/
                    journeys/
                    tracking/
                    risk/
                    alternatives/
                    weather/
                    disruptions/
                    notifications/
                    auth/
                hooks/
                routes/
                services/
                styles/
                types/
                utils/
            public/
            tests/
    backend/
        src/
            handlers/
            providers/
            models/
            services/
            repositories/
            events/
            prediction/
            risk/
            routing/
            notifications/
            utils/
        tests/
    ml/
        data_processing/
        features/
        training/
        evaluation/
        artifacts/
    infrastructure/
        template.yaml
        samconfig.example.toml
    data/
        fixtures/
        replay/
        station_profiles/
    scripts/
    docs/
        architecture.md
        data-sources.md
        risk-engine.md
        deployment.md
        evaluation.md
        demo-script.md
    .github/
        workflows/
    .env.example
    .gitignore
    README.md

Adapt the structure if another layout is clearly more maintainable.

Check existing workspace files and repository instructions before
creating or modifying files.

Do not overwrite unrelated user work.

Use clear naming and modular boundaries.

============================================================
28. DATA MODEL AND API DESIGN
============================================================

Define typed and validated internal data models.

Required entities:

- Station
- TrainService
- TrainInstance
- TrainStop
- TrainObservation
- WeatherObservation
- WeatherForecast
- DisruptionEvent
- PassengerProfile
- Journey
- JourneyLeg
- ConnectionEvaluation
- AlternativeJourney
- Notification
- UserPreferences

Train identity must include the relevant service date, not just
the railway train number.

Use UTC timestamps internally.
Display times correctly in Indian Standard Time.

Correctly handle midnight rollover, train service days and multi-day
journeys.

Implement explicit data provenance and timestamps.

Suggested REST APIs:

GET    /stations/search
GET    /trains/search
GET    /trains/{trainInstanceId}
GET    /trains/{trainInstanceId}/status
GET    /trains/{trainInstanceId}/timeline

POST   /routes/search

GET    /journeys
POST   /journeys
GET    /journeys/{journeyId}
PATCH  /journeys/{journeyId}
DELETE /journeys/{journeyId}

GET    /journeys/{journeyId}/risk
GET    /journeys/{journeyId}/alternatives
POST   /journeys/{journeyId}/simulate
POST   /journeys/{journeyId}/select-alternative

GET    /weather/stations/{stationId}
GET    /weather/routes/{journeyId}
GET    /disruptions

GET    /notifications
PATCH  /notifications/{notificationId}

GET    /preferences
PATCH  /preferences

GET    /health

Use actual authenticated API calls from the frontend.

Do not return fabricated API responses except from explicitly
configured replay/simulation providers.

Document schemas, responses and expected errors.

============================================================
29. AUTHENTICATION AND SECURITY
============================================================

Use Amazon Cognito for user accounts where practical.

Implement:

- Sign up
- Sign in
- Sign out
- User account details
- Journey ownership
- Passenger preferences
- Notification preferences

Use API Gateway and backend authorization appropriately.

A user must never be able to access another user's private journey
by modifying its identifier.

Validate every protected resource operation against ownership.

Never place AWS secret access keys in frontend code.

Never commit:

- AWS credentials
- Access tokens
- Provider secrets
- Personal email addresses
- .env files containing secrets
- Private model-data access credentials

Use appropriate secret handling and environment configuration.

Implement:

- Input validation
- Rate limiting
- Secure CORS
- HTTPS
- Least-privilege permissions
- Sanitized logs
- Private S3 storage
- Error handling without sensitive stack traces
- Protection of demo/simulation endpoints

Keep passenger information minimal.

Do not collect sensitive ticket information unnecessarily.

============================================================
30. DEVELOPMENT EXECUTION STRATEGY
============================================================

Follow an implementation-first approach.

PHASE 0: DISCOVERY AND DATA VALIDATION

- Inspect workspace and repository instructions
- Inspect installed UI skills
- Read relevant skill instructions
- Verify AWS toolchain availability
- Check AWS authentication safely
- Inspect official competition rules
- Verify railway data sources
- Inspect repository references
- Produce a concise architecture and task checklist
- Establish supported data coverage and fallback modes

Do not spend excessive time on planning.

PHASE 1: FOUNDATION

- Initialize project structure
- Configure TypeScript and Python
- Establish normalized data models
- Set up local development
- Configure linting and testing
- Create infrastructure-as-code template
- Build initial frontend design system

PHASE 2: EARLY END-TO-END VERTICAL SLICE

Build one fully working journey flow:

- Create a two-leg journey
- Obtain a train update
- Calculate connection risk
- Find an alternative
- Persist state
- Display the result in the UI
- Send an SNS alert

Deploy this minimal AWS pipeline early.

Do not wait until the end of the hackathon to discover AWS problems.

PHASE 3: CORE PRODUCT ENGINEERING

- Implement train provider adapters
- Weather ingestion
- Timetable routing
- Delay prediction baseline
- Station transfer estimator
- Uncertainty-aware risk engine
- Alternative journey engine
- Alert-policy state machine

PHASE 4: COMPLETE FRONTEND

- Home page
- Journey planner
- Journey command center
- My journeys
- Train tracker
- Weather radar
- Disruption center
- Notification center
- Authentication
- Account and settings

Integrate every interface with the backend.

PHASE 5: ADVANCED FUNCTIONALITY

- Weather-aware route recommendations
- What-if simulator
- Event relevance matching
- Validated ML improvements
- Data freshness and recovery states
- Journey risk history
- Detailed operational monitoring

PHASE 6: UI POLISH

Use the installed design and motion skills to:

- Review typography
- Refine the color system
- Improve layouts
- Improve component consistency
- Choreograph transitions
- Review animation performance
- Improve map interactions
- Fix layout shifts
- Verify responsive behavior
- Improve accessibility
- Remove generic visual patterns

PHASE 7: TESTING AND DEPLOYMENT

- Run unit tests
- Run integration tests
- Run browser tests
- Test AWS resources
- Resolve errors
- Build production frontend
- Deploy backend
- Deploy frontend
- Run deployed smoke tests
- Verify actual SNS notification flow

PHASE 8: FINAL HACKATHON PACKAGE

- Finalize README
- Architecture diagram
- Technical explanation
- Data provenance
- Model evaluation
- AWS integration explanation
- Demo scenarios
- Submission writeup
- Three-minute demonstration script

Prioritize working core features over secondary visual polish.

Do not silently leave broken features.
Maintain a task checklist and mark unresolved items honestly.

============================================================
31. TESTING AND EVALUATION REQUIREMENTS
============================================================

Write meaningful automated tests.

CONNECTION ENGINE TESTS:

- Both trains on time
- First train delayed
- Both trains delayed
- Connecting train delayed enough to restore feasibility
- Negative connection buffer
- Same-platform transfer
- Different-platform transfer
- Unknown platform
- Long passenger transfer time
- Train cancellation
- Stale train feed
- Missing ETA information
- Journey crossing midnight
- Multiple connections

ALTERNATIVE ROUTING TESTS:

- Next suitable train exists
- No suitable train exists
- Candidate departs before passenger arrival
- Candidate is cancelled
- Nearby station requires additional transfer time
- Overnight service
- Multi-leg journey
- Service operating only on selected dates

NOTIFICATION TESTS:

- Increasing risk triggers appropriate alert
- Duplicate event does not trigger duplicate logical alert
- Small fluctuations do not cause excessive warnings
- Critical cancellation bypasses normal cooldown
- Recovered connection generates a meaningful update
- Out-of-order event does not overwrite newer state

DATA TESTS:

- Malformed provider response
- Provider timeout
- Rate-limited API
- Missing weather variables
- Missing train position
- Stale observation
- Historical data mode
- Simulation mode

SECURITY TESTS:

- Unauthorized journey access
- Invalid API inputs
- Private journey isolation
- Protected simulation endpoints

FRONTEND TESTS:

- Journey creation
- Route selection
- Risk rendering
- Alternative selection
- Notification center
- Mobile navigation
- Keyboard interaction
- Loading and error states

ML EVALUATION:

Report genuine evaluation results on available appropriate data.

Measure:

- MAE in minutes
- Baseline comparison
- Arrival interval coverage
- Connection classification precision and recall where labelled
  outcomes exist
- False-alert rate
- Warning lead time
- Missing-data behavior

Where sufficient ground truth does not exist, clearly state which
metrics cannot yet be measured.

Do not manufacture test results or evaluation figures.

============================================================
32. UI QUALITY ASSURANCE
============================================================

After implementation, do not assume the UI is excellent merely
because it compiles.

Open and inspect the actual running website in a browser.

Check all pages with multiple viewport sizes:

- 1440px desktop
- 1920px desktop
- 1024px tablet
- 768px tablet
- 390px mobile
- 360px mobile

Verify:

- Text does not overflow
- Maps render correctly
- Navigation works
- Charts are readable
- Risk information is immediately understandable
- Scroll behavior is correct
- Loading states are polished
- Animations do not jitter
- Transitions are consistent
- Buttons provide feedback
- Forms work with keyboard navigation
- Focus states are visible
- Color contrast is accessible
- Reduced motion is respected
- No broken images
- No meaningless placeholder content
- No layout shifts
- No console errors

Capture screenshots of important pages.

Perform a dedicated design critique using the installed Impeccable,
Frontend Design, UI/UX Pro Max and Emil design skills.

Then implement the necessary corrections.

Do not only describe suggested UI improvements.
Apply them and verify the corrected experience.

============================================================
33. AWS DEPLOYMENT
============================================================

Deploy the working application to AWS.

Do not deploy the production application to Vercel or another
unrelated cloud platform.

First verify:

- AWS CLI installed
- AWS SAM CLI installed
- Node.js available
- Compatible Python runtime available
- AWS credentials or authorized profile configured
- Required regional service availability
- Necessary IAM permissions
- Account budget constraints

Check identity using an appropriate AWS CLI command, without exposing
credentials or unnecessary sensitive account information.

Use an appropriate AWS region based on account availability,
latency and service support.

Prefer a low-cost serverless architecture.

INFRASTRUCTURE:

Create a SAM/CloudFormation template defining the required AWS resources.

Include:

- Lambda functions
- API Gateway
- DynamoDB tables and indexes
- EventBridge schedules
- EventBridge event bus and event rules
- SNS topics and relevant controlled subscriptions
- SQS queues/dead-letter queues
- S3 buckets
- IAM roles
- CloudWatch logging and selected alarms
- Cognito resources where implemented

Create parameterized deployment settings.

Document frontend environment variables.

Example backend deployment workflow:

sam validate
sam build
sam deploy --guided

Adapt the build approach to the ML dependencies and target Lambda
runtime.

Review the infrastructure change set before applying potentially
costly or destructive changes.

FRONTEND DEPLOYMENT:

- Configure the deployed API URL
- Configure authentication parameters
- Build the production frontend
- Deploy through AWS Amplify Hosting
- Configure SPA redirects
- Use HTTPS
- Check the public application URL

Use Amplify Git-based hosting or its supported manual deployment
workflow, depending on available permissions.

Do not commit private secrets into frontend build variables.

DEPLOYMENT VERIFICATION:

- Open the deployed frontend
- Verify authentication or isolated demo access
- Create a test journey
- Verify API Gateway responses
- Verify DynamoDB persistence
- Confirm EventBridge-triggered processing
- Observe Lambda executions
- Verify connection risk calculations
- Verify alternative generation
- Deliver a test SNS alert to the confirmed recipient
- Examine CloudWatch logs
- Verify mobile layout on the deployed frontend

Do not claim deployment succeeded until the deployed system has
actually been checked.

If AWS login, MFA, SNS confirmation or other user action is required,
ask for that specific action and continue other independent work.

Do not expose or modify unrelated AWS resources.

============================================================
34. COST CONTROL
============================================================

Use AWS resources efficiently.

Prefer:

- Serverless functions
- DynamoDB on-demand capacity for prototype traffic
- Cached provider responses
- Batched processing
- Lightweight ML inference
- Controlled log retention
- Bounded retries
- Sensible schedule frequencies
- Private S3 storage with appropriate lifecycle rules

Avoid:

- Unnecessary continuously running EC2 instances
- Expensive always-running model endpoints
- Unnecessary NAT gateways
- Unbounded database scans
- High-frequency per-user duplicate polling
- Unlimited model training jobs
- Unbounded public API traffic

Check current AWS pricing and available credits before creating
services that can generate additional charges.

Do not assume every AWS service is free.

Document relevant expected costs and configuration limits.
Configure budget notifications if authorized.

Provide resource cleanup and teardown instructions.

Do not automatically delete resources containing user data.

============================================================
35. HACKATHON DEMONSTRATION MODE
============================================================

Build a controlled demonstration journey capable of showcasing the
complete product in less than three minutes.

Use realistic railway station geography and clearly labelled
replay or simulation data where necessary.

Example demonstration:

1. A passenger plans a two-train journey home.
2. Both connections initially appear feasible.
3. The first train encounters a new simulated delay scenario.
4. Weather conditions along the route are displayed.
5. The connection buffer decreases.
6. The passenger's transfer preference is considered.
7. The connection risk changes to High or Critical.
8. The real EventBridge/Lambda pipeline processes the update.
9. The alert engine sends an SNS notification.
10. The alternative routing engine finds a feasible later train.
11. The passenger switches their monitored itinerary.
12. A subsequent missing-update scenario demonstrates uncertainty
    handling.

Use the exact same real risk, routing and notification logic used by
the normal application.

Do not implement a separate fake frontend that simply animates
pre-written results.

Provide a reset mechanism for repeatable demo testing.

If an external live feed is unreliable, the demo must still work
using clearly marked replay or simulation data.

============================================================
36. DOCUMENTATION AND FINAL SUBMISSION
============================================================

Create a professional README containing:

- Project name and tagline
- Problem statement
- Product screenshots
- Solution overview
- Main features
- Architecture diagram
- AWS services and their roles
- AI/ML approach
- Connection risk calculation
- Alternative routing architecture
- Data source documentation
- Data coverage limitations
- Local development instructions
- AWS deployment instructions
- Testing instructions
- Evaluation results
- Demo instructions
- License and third-party credits
- AI coding tools used
- Future scope
- Deployed application link

Include architecture diagrams using Mermaid or another maintainable
diagram format.

Document:

- The event-driven AWS pipeline
- The predictive ETA pipeline
- The connection risk engine
- The notification decision flow
- The data freshness model

Create a concise hackathon submission writeup that explains:

1. Who benefits from Rail Relay
2. The real transportation problem
3. How Rail Relay addresses the problem
4. What makes the approach different
5. How AWS powers the solution
6. What actually works
7. Known limitations

Create a demo video script under three minutes.

Suggested video flow:

0:00–0:20
Introduce the missed-connection problem.

0:20–0:45
Create and monitor a two-train journey.

0:45–1:10
Show the weather-aware delay scenario.

1:10–1:35
Demonstrate personalized connection risk and uncertainty.

1:35–2:00
Show the actual notification and alternative journey generation.

2:00–2:25
Select and monitor the recommended alternative.

2:25–2:45
Show AWS event processing, DynamoDB and CloudWatch evidence.

2:45–2:55
Conclude with the real-world impact.

Ensure no credentials or private personal information appear
in recorded demonstrations or screenshots.

Do not submit or publish on the user's behalf without authorization.

============================================================
37. EXPLICITLY EXCLUDED FEATURES
============================================================

Do NOT implement any of these features in the current version:

- AI chatbot
- AI Copilot
- Amazon Bedrock conversational assistant
- Full indoor station navigation
- Integrated railway ticket booking
- Payment gateway
- Automatic ticket cancellation
- Offline mode
- Low-connectivity mode
- Journey sharing
- Public passenger tracking links

Do not add placeholder pages for these excluded features.

Focus development effort on the actual railway intelligence system.

============================================================
38. PRIORITIZATION FOR THE HACKATHON
============================================================

P0 — NON-NEGOTIABLE:

- Functional journey planner
- Two-leg journey monitoring
- Connection risk engine
- Personalized transfer time
- Data freshness and uncertainty handling
- Alternative journey generation
- EventBridge event processing
- Lambda backend
- DynamoDB persistence
- SNS notifications
- Working frontend hosted on AWS
- Repeatable end-to-end demo

P1 — HIGH PRIORITY:

- Train tracking map
- Delay and ETA estimation
- Route weather intelligence
- Weather-aware route recommendations
- What-if simulator
- Disruption center
- Complete journey dashboard
- Risk explanations
- Notification history
- Responsive premium design
- Automated tests
- CloudWatch monitoring

P2 — COMPLETE AFTER THE CORE IS VERIFIED:

- Broader multi-leg routing
- More station transfer profiles
- Historical ML training and evaluation
- Additional verified event providers
- Browser notifications
- Additional map enhancements
- Advanced journey history analytics
- Additional visual refinements

Build the complete requested scope where feasible.

Do not sacrifice the working P0 pipeline to finish every P2 feature.

If a data source, permission or time limit blocks a feature, document
the exact limitation and implement an honest fallback where possible.

============================================================
39. FINAL ACCEPTANCE CRITERIA
============================================================

The project is considered complete only when:

[ ] The website has an original premium visual identity.

[ ] The applicable installed frontend skills have been used.

[ ] Navigation and page transitions work.

[ ] Desktop and mobile interfaces have been visually verified.

[ ] Users can create and monitor real or clearly labeled demo journeys.

[ ] Train data is normalized and timestamped.

[ ] Scheduled, reported, estimated and simulated information are
    visually distinguishable.

[ ] Connection risk is computed from actual inputs.

[ ] Passenger transfer preferences affect the connection calculation.

[ ] Missing train updates are handled intelligently.

[ ] Alternative journeys are generated from timetable data and
    feasibility constraints.

[ ] Weather forecasts are matched to relevant route locations and times.

[ ] Disruptions are matched to affected journeys.

[ ] The what-if simulator recalculates real risk logic.

[ ] Notifications are generated by an actual backend alert engine.

[ ] At least one real EventBridge-triggered AWS processing flow has
    been demonstrated.

[ ] DynamoDB stores and retrieves journey state.

[ ] An SNS notification has been verified after user confirmation.

[ ] AWS infrastructure is reproducibly defined.

[ ] The backend is deployed and verified.

[ ] The frontend is deployed on AWS Amplify and verified.

[ ] Automated tests have been executed.

[ ] No material security flaws have been knowingly left unresolved.

[ ] No credentials are committed.

[ ] No fabricated model metrics are displayed.

[ ] Live, historical replay and simulation modes are clearly labeled.

[ ] The public repository is prepared.

[ ] The README and architecture documentation are complete.

[ ] A repeatable hackathon demo is available.

[ ] All unresolved limitations are documented honestly.

============================================================
40. FINAL INSTRUCTION
============================================================

Think like a startup building its first exceptional product, not a
student submitting a basic CRUD application.

The technical depth should come from:

- Event-driven cloud architecture
- Uncertainty-aware predictive intelligence
- Explainable connection-risk assessment
- Personalized transfer modelling
- Time-dependent route optimization
- Adaptive notification scheduling
- Weather and disruption intelligence
- Resilient real-time data processing

The product quality should come from:

- Exceptional UI/UX
- Clear product identity
- Thoughtful typography
- Excellent interaction design
- Purposeful animation
- Interactive mapping
- High-quality data visualization
- Responsive layouts
- Accessibility
- Smooth, consistent user journeys

Use the installed skills throughout design, development and review.

The objective is not to make a website that merely looks like it
works.

Build an application that genuinely works.

Proceed autonomously through implementation, testing and AWS
deployment wherever permissions and credentials allow.

Do not repeatedly ask unnecessary questions when sensible,
documented engineering decisions can be made.

Ask for user input only when essential information, credentials,
permissions, account confirmation or meaningful decisions are missing.

Start by inspecting the repository, validating data availability,
reading the applicable UI skills and checking the AWS development
environment.

Then implement the project from zero to completion.

Final output must include:

- A working codebase
- AWS deployment status
- Deployed application URL if successfully deployed
- Features completed
- AWS resources successfully integrated
- Test results
- Verified data sources
- Known limitations
- Exact remaining user actions, if any

Build Rail Relay to compete for the top positions in AWS Winter Hacks.