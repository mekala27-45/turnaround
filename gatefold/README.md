# Gatefold

Which flights should get a terminal gate if an arriving plane can also park remotely? Try the [interactive planner](https://mekala27-45.github.io/turnaround/gatefold.html) or open [the standalone file](../web/public/gatefold.html) locally after downloading it.

Gatefold contains a synthetic schedule separate from the historical data in Turnaround. The six drawn stands are interchangeable. The display counts the people on a flight once. It does not model gate compatibility, towing, staffing, walking distances or real airport operations.

## Reproduce a conflict

1. Start with four gates and five minutes of clearance. At 06:40 the Seattle flight is at A3 under **Optimize**. Switch to **First come** to see why the passenger count changes even though both plans fit 15 flights.
2. Select **Replay delays** and choose GF282. It arrives at 07:10, when the late Denver flight still occupies A2. The Atlanta flight goes to a remote stand. Select **Hindsight** to see what could have changed if all delays had been known.
3. Try **Test extra spacing**. Adding five minutes to the planning allowance changes the assignments, even though the required clearance on the day stays fixed. Download the full trial data to inspect individual mornings.

## Trace a blocked reservation

The conflict board always uses **Replay delays**, even while the map displays another policy. Select either flight number to open the frozen replay at that arrival. For GF282, gate A2 stays unavailable from 07:10 until 07:50 because GF315 departs at 07:45 and the configured clearance lasts five minutes. The 40 minutes measure overlap, not waiting time. The replay sends GF282 directly to remote parking.

## Scheduling model

Every flight occupies a half-open interval from arrival through departure plus clearance. Create a vertex for every distinct start and release time. Connect successive times with idle edges of capacity K, the number of available gates. Each flight contributes a parallel or skipping edge of capacity one with cost `-(passengers * (N + 1) + 1)`, where N is the number of flights.

One unit of flow follows a gate through the day. No more than K flight edges can cross a given instant. Conversely, every feasible selection can be sorted by start time and assigned to the first free gate, since the earlier intervals block fewer than K gates at that instant. These two properties make the flow model exact under the stated assumptions. The cost breaks passenger ties in favor of more flights.

Successive shortest paths use Bellman-Ford on the residual network. Reverse edges let a later path cancel an earlier choice. With V distinct times and E edges, the search takes O(KVE) time and O(V+E) space. Equal scores use stable edge order. Equal arrivals sort by end time and flight code.

The replay freezes the scheduled passenger-optimal assignments. Delays shift both endpoints. Each flight checks only its reserved gate in actual arrival order. An occupied reservation sends the flight remote immediately. A planned remote flight stays remote. Hindsight solves a different problem with all realized intervals available up front.

## Synthetic results

| Policy | People at gates | Flights at gates |
| --- | ---: | ---: |
| First come | 2,035 | 15 |
| Optimized schedule | 2,354 | 15 |
| Frozen replay with the example delays | 1,403 | 9 |
| Hindsight with the same delays | 2,005 | 13 |

For the sensitivity run, replace the input delays with 200 generated mornings, seed 1926. Each flight draws 0, 5, 15, 30 or 45 minutes independently with probabilities 45%, 25%, 15%, 10% and 5%. All four policies receive identical draws. The reported percentiles use nearest ranks.

| Planned extra minutes | Planned people | Mean served | 10th percentile | 90th percentile |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 2,354 | 1,861.21 | 1,582 | 2,097 |
| 5 | 2,118 | 1,864.69 | 1,640 | 2,118 |
| 10 | 1,907 | 1,812.52 | 1,724 | 1,907 |
| 15 | 1,907 | 1,812.52 | 1,724 | 1,907 |

The small mean difference between zero and five extra minutes is descriptive. Ten and fifteen minutes lead to the same assignments here. Real delays can be correlated, and these results provide no estimate for a particular airport.

## Run locally

From the repository root with Node 22 or newer, run the following commands.

```sh
node gatefold/build.mjs
node gatefold/build.mjs --check
node --test gatefold/tests.mjs
node gatefold/benchmark.mjs > Gatefold-Benchmark.json
```

The tests exhaust all subsets for 200 eight-flight schedules. Additional cases exercise residual reassignment, equal endpoints, permutation invariance, input errors, tie breaking and the frozen replay. The existing web suite runs the standalone page at three viewport widths.

Use **Schedule CSV** for editable inputs. The plain header is `id,to,start,end,pax,delay`. Times are integer minutes from midnight. No quoted fields or embedded commas are supported. **Export plan** includes every assignment and the clock minute. In replay and hindsight, exported start and end times include the delay. The gate label Remote indicates no contact gate. A time ending in +1 is on the following day.
