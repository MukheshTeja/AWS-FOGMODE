# Rail Relay — Implementation Changelog & Developer Handoff

**Date:** 19 December 2026  
**Project:** AWS Winter Hacks — Rail Relay
**Scope:** Journey planning fixes, cancellation handling, regression testing and cancellation status display.

## 1. Overview

This update addresses issues discovered while testing the journey-planning and connection-monitoring workflows.

The work focuses on:
- Correct handling of empty journey-planner query parameters.
- Excluding cancelled train runs from alternative journey searches.
- Preserving cancellation information during backend processing.
- Displaying a prominent cancellation indicator in the journey timeline.
- Adding regression coverage for cancellation-related behaviour.

## 2. Files Modified

### `apps/web/src/planner.tsx`
**Issue:** Empty query parameters could incorrectly be interpreted as populated train selections.

**Change:** Updated parsing of `trains` and `via` query parameters to filter out empty strings and whitespace.

**Expected result:** Opening the planner through a normal journey search correctly selects the journey-planning flow rather than incorrectly selecting booking-monitoring mode.

### `backend/rail_relay/engine.py`
**Issue:** A cancelled train could become eligible for alternative searches again after the disruption scenario was reset.

**Change:**
- Added an `excluded_runs` parameter to the alternative-search function.
- Excluded train-run IDs present in the journey's `cancelled_runs` list.
- Passed the persistent exclusion list from `evaluate()` into `search()`.

**Expected result:** A cancelled train run is excluded from subsequent alternative searches without removing the train service from the catalogue.

### `backend/rail_relay/main.py`
**Change:** During cancellation processing, the affected second train's run ID, including its date, is stored in the journey's `cancelled_runs` list.

Duplicate run IDs are avoided.

**Expected result:** Cancellation information is retained separately from the temporary scenario state.

### `backend/tests/test_pipeline.py`
**Change:** Added `test_cancelled_run_stays_excluded_after_switch`.

The test:
1. Creates a guest journey.
2. Plays the cancelled-connection scenario.
3. Retrieves an alternative.
4. Switches monitoring to that alternative.
5. Checks that the cancelled run does not reappear in subsequent alternatives.

### `apps/web/src/visual.tsx`
**Issue:** Cancellation was displayed as ordinary status text rather than a prominent visual indicator.

**Change:** Added a conditional `CANCELLED` badge when `t.status === "Cancellation"`.

The ordinary status text is suppressed for cancelled trains to avoid duplicate status information.

### `apps/web/src/express.css`
**Change:** Added `.cancelled-badge` styling using red text, border and a light red background, with bold typography.

The existing `.badge` class is reused.

## 3. Verification Results

All reported automated checks passed on 19 December 2026.

| Verification | Result |
|---|---:|
| Backend pytest | 42 passed |
| Frontend Vitest | 9 passed |
| Frontend Playwright | 5 passed |
| TypeScript check | Passed |
| Vite production build | Passed |

**Total automated tests: 56 passed, 0 failed.**

### Warnings
- Two backend dependency deprecation warnings.
- Vite reports a JavaScript bundle chunk larger than 500 kB. Production build succeeds, but bundle optimization may be considered later.

These warnings did not cause test or build failures.

## 4. Known Limitations / Pending Work

### Demo Reset
The cancellation exclusion list and cancellation history have not yet been fully integrated with the Demo Reset workflow.

Required behaviour:
- A cancellation should remain visible throughout the current demo session.
- Switching to an alternative should not erase the original cancellation record.
- Demo Reset should clear temporary cancellation records and exclusions.
- Original train services should become available again after reset.

### Cancellation history display
The timeline currently displays the cancellation badge while the train object has `status === "Cancellation"`.

The cancellation record should also remain visible after switching to a replacement, until the demo is reset. This persistence/display behaviour still requires verification and implementation.

### Further manual validation
Continue testing:
- Normal journey planning.
- Two-train connections.
- Platform changes.
- Delays and dense fog.
- Cancellation and alternative switching.
- Browser refresh and Demo Reset.
- Alert history consistency.

## 5. Developer Handoff — Frontend/UI Work

The following frontend work can proceed independently:

- Improve journey timeline hierarchy and readability.
- Improve cancelled-train status presentation.
- Improve alternative-service cards and replacement selection.
- Improve responsive layouts and mobile experience.
- Improve alert history and disruption explanations.
- Improve loading, empty and error states.

**Important:** Preserve the existing API contracts, train status values, journey state transitions and backend cancellation logic.

Coordinate changes to `visual.tsx` and `express.css`, as these files contain the cancellation indicator implemented in this update.

Run the frontend tests and production build before merging UI changes.

## 6. Suggested Git Workflow

This implementation should be committed on a dedicated feature branch rather than directly to `main`.

Suggested branch:

`feature/cancellation-handling-and-planner-fixes`

Suggested commit message:

`fix: improve cancellation handling and journey planning`

The frontend/UI redesign should be developed on a separate branch and merged through a reviewed pull request.

---

**Implementation status:** Core changes implemented and automated checks passing. Demo Reset integration and persistent cancellation display remain outstanding.
