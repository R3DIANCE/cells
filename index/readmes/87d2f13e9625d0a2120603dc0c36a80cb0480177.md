# eventemitter

Events for [Blood](https://blood-lang.org/): an event emitter, a typed event bus and
publish/subscribe with wildcard topics, and the parts that go with them, such as queues, debounce
and derived state. The design is the observer pattern: something happens, and everybody who
subscribed is called.

```sh
blood pkg add github:R3DIANCE/blood-eventemitter@v0.2.0 --path eventemitter --name eventemitter
```

```blood
namespace app

struct Login { name: str }

/// Your state, with an emitter for each kind of event.
struct App {
    on_login: eventemitter.Emitter<fn(mut App, Login) -> ()> = eventemitter.Emitter.new(),
    visits: u64 = 0,
    log: Vec<str> = [],
}

/// Emits a login: calls every listener, one after the other.
fn App.login(mut app: App, event: Login) {
    let walk = app.on_login.walk()
    while app.on_login.next(mut walk) is .Some(call) { call(mut app, event) }
}

fn greet(mut app: App, event: Login) { app.log.push("Hello ${event.name}") }

fn main() needs { std.sys.Stdio } fails { std.sys.IoError } {
    let app = App {}
    let greeter = app.on_login.on(greet)
    app.on_login.on { mut app, _ => app.visits += 1 }
    app.on_login.once { mut app, event => app.log.push("${event.name} is the first") }

    app.login(Login { name: "Ada" })
    app.on_login.off(greeter)
    app.login(Login { name: "Bob" })

    for line in app.log { std.sys.Stdio.write_out("$line\n")? }
    std.sys.Stdio.write_out("${app.visits} visits\n")?
}
```

```text
Hello Ada
Ada is the first
2 visits
```

It needs no permissions (`caps: []`), has no dependencies, never reads a clock and starts no
threads.

## Why listeners get the state

A function you store in Blood cannot capture variables. So a listener gets what it works on as its
first parameter, and the event as its second: `fn(mut App, Login) -> ()`. That can be a function or
a closure that captures nothing.

There are two ways to emit:

- **The emitter is part of the state**, as above. Write the loop once for each kind of event. The
  walk borrows nothing, so listeners may do anything: subscribe, unsubscribe, emit.
- **The state is separate.** `emitter.emit(mut state, event)` does the loop for you. The listeners
  cannot reach the emitter then.

A listener can also be a struct, to give a function data of its own, or an enum that you `match`
on, which is a little faster than a function:

```blood
@derive(Copy)
struct Near { room: u32, player: u32, hear: fn(mut World, u32, str) -> () }

world.chat.add(Near { room: 1, player: 7, hear: show_text })
let walk = world.chat.walk()
while world.chat.next_where(mut walk, { l => l.room == room }) is .Some(l) {
    let hear = l.hear
    hear(mut world, l.player, text)
}
```

## What is in it

Every part stands alone, and you pay only for those you use.

| | |
|---|---|
| `Emitter<L>` | listeners with priorities, groups, `once`, `mute`, conditions; handles that go stale instead of reaching somebody else |
| `Topics<L>` | listeners for `user.*.created` or `user.**`, found in a tree |
| `Bus` | `@derive(eventemitter.Bus)` on a struct of emitters: `off_group`, `clear`, `compact`, `stats` for all of them |
| `Queue<E>` | events for later, up to a limit; when full it refuses or drops the oldest |
| `Latest<K, E>` | events for later, only the newest for each key |
| `Frame<E>` | events that everybody can read for one frame, without listeners |
| `Debounce<E>` `Throttle<E>` `Delay<E>` | events and time; you pass the time in |
| `History<E>` | the last events, for those who come later (sticky events, replay) |
| `Value<T>` `Graph<C>` | derived state that updates each thing once, also when it depends on two changed things |
| `Depth` | a limit for events that cause events |

Blood's `std` has channels and a slot map, but nothing that calls subscribers.

## Subscribing

```blood
let l = app.on_login.on(greet)
app.on_login.once(greet)
app.on_login.on_with(eventemitter.Options { priority: 10, group: 7 }, greet)

app.on_login.off(l)                      // false if it was over already
app.on_login.mute(l)                     // and unmute; it keeps its place
eventemitter.off_group(mut app, 7)       // in every emitter of a struct that derives Bus
eventemitter.stats(app)                  // listeners, the most in one emitter, bytes, lost events
```

Give each window, plugin or connection a group of its own, and one call ends all it subscribed to.
Blood runs no code when a value goes away, so nothing can unsubscribe by itself. If `stats(app).most`
only ever grows, somebody forgets to.

## Rules during an event

- Listeners are called by priority, highest first, then in the order they subscribed.
- Who subscribes during an event gets the next one, not this one.
- Who is unsubscribed or muted during an event is not called any more, not even for this one.
- A `once` listener is unsubscribed before it is called, so an event inside its call does not reach
  it again.
- An event inside an event runs to its end first. With `Depth` you set how far that may go. A
  `Queue` avoids it: put events in, and emit them when the current one is done.
- You may leave the loop at any time, for example to stop the event or because a listener failed.

All of this is tested against a simple model with random changes during events.

## Listeners that can say no, or fail

What a listener returns is up to you. With `eventemitter.Flow` it can stop the event, which makes a
"before" event; what follows it is another emitter:

```blood
before_save: eventemitter.Emitter<fn(mut Draft, ()) -> eventemitter.Flow>,
after_save: eventemitter.Emitter<fn(mut App, Draft) -> ()>,

if before_save.ask(mut draft, ()) is .Some(who) { return }   // `who` answered .Stop
```

Here the event itself is the state, so the listeners may also change it.

A stored function cannot declare failures, but it can return them. Your loop decides whether to
stop at the first error or to collect them:

```blood
let walk = app.on_save.walk()
while app.on_save.next(mut walk) is .Some(call) {
    if call(mut app, event) is .Err(e) { errors.push(e.clone()) }
}
```

## Topics

```blood
topics: eventemitter.Topics<fn(mut App, str, Order) -> ()>,

app.topics.on("order.*.paid", ship)?
app.topics.on("order.**", audit)?

let hits = eventemitter.Hits.new()
app.topics.publish("order.42.paid", mut hits)
while app.topics.next(mut hits) is .Some(call) { call(mut app, "order.42.paid", event) }
```

`*` stands for one part, `**` for any number of parts, also none. A pattern with an empty part, or
with a star beside other characters, is refused. Patterns share their beginnings, so the time
depends on the topic and what matches it, not on how many patterns there are.

## Later

```blood
let todo: eventemitter.Queue<Job> = eventemitter.Queue.new(1000, .Refuse)
todo.push(job)                               // false: full
let left = todo.len()
while todo.pop_some(mut left) is .Some(job) { app.run(job) }   // what is added now waits

let search: eventemitter.Debounce<str> = eventemitter.Debounce.with_most(300, 2000)
search.push(now, text)
if search.poll(now) is .Some(text) { app.search(text) }

let delay: eventemitter.Delay<Job> = eventemitter.Delay.new()
let timer = delay.add(now + 5000, job)
delay.cancel(timer)
while delay.due(now) is .Some(job) { app.run(job) }
```

`now` is a number that does not go back, in any unit. Each of them has `wake()`, which says when to
look again.

## Derived state

```blood
let price = app.graph.source()
let count = app.graph.source()
let sum = app.graph.derive([price, count], { mut c => c.set_sum(c.price * c.count) })
let tax = app.graph.derive([sum], { mut c => c.set_tax(c.sum / 10) })
app.graph.derive([sum, tax], show_total)

app.graph.touch(price)
app.graph.touch(count)
app.graph.run(mut cart)
```

A step returns whether its result changed. Touch as much as you like, then `run` once: each step
runs at most once, after everything it depends on, and not at all if nothing it depends on really
changed.

## Threads

An emitter belongs to one thread. To bring events from others, use a bounded
`std.sync.Channel<E>`: they `send`, and the thread of the emitter takes them with `recv`,
`recv_timeout` or `try_recv` and emits. `recv` is also how you wait for the next event. A test does
this with four threads. There is no wrapper for it here, because it would add nothing.

## Memory

| | bytes |
|---|---|
| listener that is a function | 24 (a function is 16 in Blood) |
| listener of your own type `L` | `L` + 8 |
| group | 4 for each listener of an emitter that uses groups |
| handle | 8 |
| empty emitter | 64, nothing on the heap |

Storage grows by doubling and is used again. Emitting never allocates, and neither do subscribing
and the other parts once they have reached their size. `eventemitter.compact` gives spare memory
back.

## Speed

On an i7-14700KF, for listeners that only add a number:

| | this | by hand |
|---|---|---|
| emit to 1 listener | 2.4 ns | 1.2 ns |
| emit to 10 | 17.5 ns | 11.4 ns |
| emit to 1,000 | 1,523 ns | 1,142 ns |
| replace one of 1,000 listeners | 25.4 ns | 1,277 ns |
| find the listener among 10 patterns | 49.1 ns | 32.3 ns |
| among 1,000 | 52.9 ns | 2,781 ns |

"By hand" is a loop over a `Vec` of functions, or over all patterns. The rules above cost about half
a nanosecond for each listener. More numbers, and how they were measured, are in
[BENCHMARKS.md](https://github.com/R3DIANCE/blood-eventemitter/blob/main/BENCHMARKS.md).

## Limits

- Unsubscribing looks a handle up by halving, so it takes longer the more listeners there are:
  16.6 ns to replace one of 10, 87.4 ns to replace one of 100,000.
- Subscribing with a priority moves the listeners after it.
- An emitter gives out 2^52 handles in its life and traps after that.
- `emit`, `ask` and `emit_when` need a state that owns its data and holds no functions. For a state
  with an emitter in it, write the loop.
- Handles belong to their emitter. Two emitters give out equal ones.

## Licence

MIT
