# blood-ecs

An entity component system for [Blood](https://blood-lang.org/). Your world is a plain struct of
typed stores, and one derive ties them together.

```sh
blood pkg add github:R3DIANCE/blood-ecs@v0.2.1 --name ecs
```

```blood
namespace app

@derive(Copy)
struct Vec2 { x: f32 = 0.0, y: f32 = 0.0 }

@derive(ecs.World)
struct Game {
    entities: ecs.Entities = ecs.Entities.new(),
    position: ecs.Column<Vec2> = ecs.Column.new(),
    velocity: ecs.Column<Vec2> = ecs.Column.new(),
    frozen: ecs.Tag = ecs.Tag.new(),
    on_entity: ecs.Observers<Game> = ecs.Observers.new(),
    score: u64 = 0,
}

fn spawn_ball(mut g: Game, x: f32) -> ecs.Entity {
    let e = g.entities.spawn()
    g.position.insert(e, Vec2 { x })
    g.velocity.insert(e, Vec2 { x: 1.0 })
    e
}

fn movement(mut g: Game, dt: f32) {
    let q = ecs.Query.new()
    while q.next2(g.position, g.velocity) {
        if g.frozen.has(q.entity) { continue }
        let p = g.position.at(q.a)
        p.x += g.velocity.at(q.b).x * dt
        g.position.put(q.a, p)
        if p.x > 100.0 { ecs.despawn(mut g, q.entity) }
    }
}

/// Tells the observers what has happened, once a frame.
fn observe(mut g: Game) {
    while g.entities.next_change() is .Some(change) {
        let walk = g.on_entity.walk()
        while g.on_entity.next(mut walk, change) is .Some(call) { call(mut g, change.entity) }
    }
}

fn main() needs { std.sys.Stdio } fails { std.sys.IoError } {
    let g = Game {}
    g.entities.watch()
    g.on_entity.on(.Despawned) { mut g, _ => g.score += 1 }

    for i in 0u32..10 { spawn_ball(mut g, i.to_f32() * 10.0) }
    g.frozen.add(g.entities.at(9))
    for _ in 0..35 {
        movement(mut g, 1.0)
        observe(mut g)
    }
    std.sys.Stdio.write_out("${g.score} balls are out, ${g.entities.len()} are left\n")?
}
```

```text
2 balls are out, 8 are left
```

It needs no permissions (`caps: []`). Its one dependency is
[eventemitter](https://github.com/R3DIANCE/blood-eventemitter), which needs none either; `blood pkg add`
gets it with this package. If you use `eventemitter` yourself, take v0.3.0, because Blood allows only one
version of it in a project.

## What is in it

| | |
|---|---|
| `Entities`, `Entity` | 8-byte handles with generations: an old handle never reaches the slot's next owner |
| `Column<T>` | one component type, packed densely; any `T`, including ones that own memory |
| `Tag` | a component with no data, one bit per entity |
| `Query` | `next`, `next2`, `next3`, `next4`, `next_tagged`, `next_entity` |
| `Tree` | parents and children, with a walk that visits parents first |
| `Events<T>` | messages between systems that last one frame |
| `Observers<W>` | functions to call when entities or components come, change or go |
| `Edits<T>` | inserts and removals to make later |
| `World` | the derive behind `despawn`, `despawn_tree`, `sweep`, `clear`, `compact` and `memory` |

## Queries

`q.next2(a, b)` steps to the next entity that has both components. `q.entity` is that entity, and
`q.a` and `q.b` are its rows in the two columns: read them with `at` (a copy) or `view_at` (a
borrow), write with `put`.

- **It picks the order for you.** A query walks the smallest column, so its cost follows the
  rarest component.
- **It notices columns that line up.** Columns filled in the same order are read side by side
  without an index. `a.align(b)` lines up two that are not.
- **The whole world stays usable in the loop.** Nothing is borrowed between steps. You may spawn,
  change any column, and despawn the entity you stand on.
- **For any other entity, wait.** `g.entities.doom(e)` marks it and `ecs.sweep(mut g)` despawns
  everything marked.

Skip entities with an `if` and `continue`, as `movement` does with `frozen`.

`Column.each` and `Column.update` take a closure and suit a pass over one column. A closure cannot
use other fields of the same world, so prefer a `Query` when you need them.

## Changes

```blood
g.position.track()
let seen: u32 = 0
// each frame
let q = ecs.Query.new()
while q.next(g.position) {
    if g.position.changed(q.a, seen) { upload(q.entity, g.position.at(q.a)) }
}
seen = g.position.next_tick()
```

A row counts as changed when it is written, not when it is read. Columns you do not track pay
nothing for it.

## Observers

`g.entities.watch()` notes every spawn and despawn from then on, and `g.health.watch()` every insert,
change and removal in that column. You take the notes out where it suits your frame, for example
after `sweep`:

```blood
while g.health.next_change() is .Some(change) {
    match change.what {
        .Inserted => show_bar(mut g, change.entity),
        .Changed => update_bar(mut g, change.entity),
        .Removed => hide_bar(mut g, change.entity),
        _ => (),
    }
}
```

If plugins should be able to subscribe, keep `Observers` in the world and call them, as `observe`
does in the first example. What is subscribed gets the world and the entity:
`g.on_health.on(.Changed, update_bar)`. `off` ends it.

The rules:

- **Nothing is called in the middle of an insert or a despawn.** A column does not know the world it
  is in. For something that must happen at once, call it after the `insert`.
- **Whoever is told may change the world in any way.** What that causes is noted behind what waits
  already, and the same loop tells about it. So a loop in which each change of a component leads to
  another change of it never ends. Take only `g.health.changes()` of them if you need that.
- **In order, but for each store by itself.** You choose which store comes first.
- **It is the past.** By the time you are told, the entity may be gone. Ask with `get` or `is_alive`.
  Of a removed component the value is gone, so keep what you have to release somewhere else.
- **Many writes are one change.** A component that was written several times since the last round is
  told once. `next_tick` starts a new round for this, too.
- A `Tag` and a `Tree` cannot be watched.

A watched column costs what a tracked one does, and 16 bytes for each note until you take it. Notes
that nobody takes pile up. A store that nobody watches notes nothing.

## Over a network

An `Entity` means something only in its own world. Give what you send a number of your own: a
`Column<NetId>` on the server, and a `Map` from the number to the `Entity` on the client.
[network_tests.blood](network_tests.blood) does this with
[eventemitter.shared](https://github.com/R3DIANCE/blood-eventemitter/tree/main/shared): the changes of a
watched column become events for all clients, and what a client sends changes the world of the
server. That takes some 80 lines, which depend on your game, so there is no package for it. `ecs`
itself does not depend on `eventemitter.shared`.

## Hierarchy

```blood
g.tree.attach(wheel, car)
g.tree.descend(car, |part, depth| { .. })
ecs.despawn_tree(mut g, car)
```

`attach` refuses to make an entity its own ancestor. Despawning only the parent turns its children
into roots.

## Memory

| | bytes |
|---|---|
| entity | 4, plus 4 while its slot waits for reuse |
| component | its own size + 8 + 4 |
| tracked component | 4 more |
| tag | 1 bit per entity in the world |
| entity in a `Tree` | 28 |

The index of a column is paged, 1 KB for each run of 256 entities that uses it, so a component that
only a few entities have stays small in a world of any size. Storage grows by doubling;
`ecs.compact(mut g)` gives the spare part back, and `ecs.memory(g)` tells you what a world uses.

Once a world has reached its working size, a frame of queries, spawns, despawns and events does not
allocate, watched or not. Tests check that.

## Speed

On an i7-14700KF:

| | per entity |
|---|---|
| position += velocity, 10,000 entities | 1.0 ns |
| the same, 1,000,000 entities | 1.1 ns |
| 1,000,000 entities, columns in different orders | 7 to 13 ns |
| the same after `align` | 1.1 ns |
| position += velocity for 100 entities in 10,000 | 1.8 ns per match |
| look up a component by entity | 2.2 ns |
| spawn with two components, then despawn | 12 ns |

[BENCHMARKS.md](BENCHMARKS.md) has more numbers, and how they were measured.

## Worlds

`@derive(ecs.World)` covers each field that is a store of this package, a store of your own that
implements `ecs.World`, or another world. Other fields, like `score`, are left alone.

A `Tag` keeps no generations. If a handle may be out of date, ask `g.entities.is_alive(e)` before
using it with a tag, and before inserting a component.

## Licence

MIT
