# blood-cron

Cron expressions and a job queue for [Blood](https://blood-lang.org/). Ask when a schedule runs
next, or give a queue your tasks and let it tell you what is due.

```sh
blood pkg add github:R3DIANCE/blood-cron@v0.1.0 --name cron
```

```blood
namespace app

enum Task {
    Backup,
    Report { to: str },
}

fn now() -> i64 needs { std.sys.Clock } {
    std.i64.div_floor(std.time.wall_ns(), 1_000_000_000)
}

fn main() needs { std.sys.Clock, std.sys.Stdio } fails { cron.Error } {
    let jobs: cron.Jobs<Task> = cron.Jobs.new()
    jobs.add("0 3 * * *", .Backup, now())?
    jobs.add("*/15 9-17 * * MON-FRI", .Report { to: "team" }, now())?

    while true {
        while jobs.due(now()) is .Some(run) {
            if jobs.task(run.job) is .Some(task) {
                match task {
                    .Backup => std.sys.Stdio.eprintln("backing up"),
                    .Report { to } => std.sys.Stdio.eprintln("report for $to"),
                }
            }
        }
        std.time.sleep(std.time.seconds(jobs.wait(now(), 60).to_i64()))
    }
}
```

The package never reads a clock and never sleeps. You pass the time in, as Unix seconds, so it
needs no permissions and your tests decide what time it is.

## Schedules

```blood
let s = cron.parse("30 9 * * MON-FRI")?
s.next(t)          // the first run after t, as Option<i64>
s.prev(t)          // the last run before t
s.matches(t)       // does it run at t?
s.describe()       // At 09:30, Monday to Friday
"$s"               // 30 9 * * 1-5

let runs = s.runs(t)
while runs.next() is .Some(at) { .. }
```

Two expressions that mean the same give equal schedules, and `"$s"` prints both the same way.

| | |
|---|---|
| `30 9 * * *` | minute, hour, day of month, month, day of week |
| `*/10 30 9 * * *` | six fields: seconds first |
| `1,15` `9-17` `*/5` `10-40/5` `5/10` | lists, ranges, steps, and steps from a start |
| `22-2` `FRI-MON` `NOV-FEB` | ranges that go past the end |
| `JAN`-`DEC`, `SUN`-`SAT` | names in any case; Sunday is 0 or 7 |
| `L` `L-3` | the last day of the month, three days before it |
| `15W` `LW` | the working day (Monday to Friday) nearest the 15th, the last working day |
| `FRI#2` `FRIL` | the second Friday, the last Friday |
| `?` | the same as `*`, in the two day fields |
| `@yearly` `@monthly` `@weekly` `@daily` `@hourly` | also `@annually` and `@midnight` |
| `@every 1h30m` | an interval, in `d`, `h`, `m` and `s` |

If day of month and day of week are both restricted, a day needs only one of them, as in classic
cron: `0 0 13 * FRI` runs on every 13th and every Friday. A field that starts with `*` does not
count as restricted, so with `*/2` in one of them a day needs both.

Mistakes are explained, and days that no month has are refused:

```
0 25 * * *
  ^ hour, column 3: 25 is outside 0 to 23
0 0 31 2 *
    ^ day of month, column 5: no month has such a day, so this would never run
```

That is `e.point(text)`. `"$e"` is the sentence alone, and `e.kind`, `e.field` and `e.at` are for
programs.

## Time zones

```blood
let berlin = cron.Zone.parse("CET-1CEST,M3.5.0,M10.5.0/3")?
s.next_in(t, berlin)
```

A zone is `Zone.utc()`, `Zone.fixed(seconds)` or a POSIX rule like this one. The rule for a place
is the last line of its tzdata file; Blood's own `time` package reads those files and returns it
from `footer()`.

When clocks change, a schedule that names particular hours still runs once that day. If its time
is skipped, it runs at the moment of the change; if its time comes twice, only the first counts.
A schedule for every hour, such as `*/10 * * * *`, just goes on through both.

A zone knows one rule and uses it for all years, so runs in years with other rules can be off. It
reads the `M` form of dates, which almost all zones use, and not the `J` form.

## Jobs

`jobs.add(text, task, now)` is the short way. `add_with` takes a parsed schedule and options:

```blood
jobs.add_with(s, task, now, cron.Options { zone: berlin, spread: 300, key: cron.key("backup") })
```

| | |
|---|---|
| `zone` | the zone the schedule is read in |
| `catch_up` | after a break, `false` gives one run for everything missed, `true` gives each missed run |
| `max_late` | drops runs that are more than this many seconds late |
| `spread`, `key` | delays the job by up to `spread` seconds, always the same for the same key, so jobs do not all start at once |
| `limit` | removes the job after this many runs |

`due(now)` returns a `Run`: its `job`, the time `at` it was planned for, `since` for the oldest run
it stands for, and `last`. There is also `next_wake`, `wait`, `pause`, `resume`, `reschedule`,
`remove`, `next_run`, `each` and `restart`. A handle to a removed job never reaches a later one.

Jobs live in memory only. To notice runs missed while your program was off, save the time of the
last run and pass it as `now` when you add the job.

## Memory

| | bytes |
|---|---|
| `Schedule` | 40, `Copy`, nothing on the heap |
| `Zone` | 24, `Copy` |
| job in a queue | 84, plus your task as an `Option` |

Parsing and searching never allocate. A queue allocates only while it grows, and `jobs.reserve(n)`
does that up front. Tests check all of this.

## Speed

`blood bench` on a Windows desktop PC:

| | |
|---|---|
| next run of `*/15 * * * *` | 10 ns |
| next or previous run of `30 9 * * MON-FRI` | 18 to 20 ns |
| the same in Berlin time | 43 to 47 ns |
| next run of `0 0 * * FRIL` | 16 ns |
| next run of `0 0 29 2 *` | 15 to 16 ns |
| read an expression | 100 ns |
| take a due run and plan the next, 1,000 jobs | 65 ns |
| the same with 100,000 jobs | 120 to 150 ns |
| add a job to 10,000 others and remove it | 36 ns |

The search goes from one matching month to the next and never steps through minutes, so a leap day
years away costs about as much as tomorrow morning.

## Limits

- Times are whole seconds from the year 1 to 9999. There is no year field and no leap second.
- `@reboot` and commands in the expression are refused: this is not a crontab file reader.
- `L` alone as a day of week is refused, because programs disagree about it.

If five fields are all you need, Blood's own `schedule` package also reads those, next to its
retry policies.

## Licence

MIT
