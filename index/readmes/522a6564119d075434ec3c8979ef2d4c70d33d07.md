# blood-ecs

An entity component system for [Blood](https://blood-lang.org/). Your world is a plain struct of
typed stores, and one derive ties them together.

```sh
cells add @r3diance/ecs
# or
blood pkg add github:R3DIANCE/blood-ecs@v0.1.0 --name ecs
```

```blood
namespace game

@derive(Copy)
struct Vec2 { x: f32 = 0.0, y: f32 = 0.0 }

@derive(ecs.World)
struct Game {
    entities: ecs.Entities = ecs.Entities.new(),
    position: ecs.Column<Vec2> = ecs.Column.new(),
    velocity: ecs.Column<Vec2> = ecs.Column.new(),
    frozen: ecs.Tag = ecs.Tag.new(),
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
        if p.x > 100.0 {
            g.score += 1
            ecs.despawn(mut g, q.entity)
        }
    }
}
```

## What is in it

| | |
|---|---|
| `Entities`, `Entity` | 8-byte handles with generations: an old handle never reaches the slot's next owner |
| `Column<T>` | one component type, packed densely; any `T`, including ones that own memory |
| `Tag` | a component with no data, one bit per entity |
| `Query` | `next`, `next2`, `next3`, `next4`, `next_tagged`, `next_entity` |
| `Tree` | parents and children, with a walk that visits parents first |
| `Events<T>` | messages between systems that last one frame |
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
allocate. A test checks that.

## Speed

`blood bench` on a Windows desktop PC:

| | per entity |
|---|---|
| position += velocity, 10,000 entities | 1.1 ns |
| the same, 1,000,000 entities | 1.1 to 1.4 ns |
| 1,000,000 entities, columns in different orders | 9 to 17 ns |
| the same after `align` | 1.1 to 1.3 ns |
| position += velocity for 100 entities in 10,000 | 1.9 ns per match |
| look up a component by entity | 2.4 ns |
| spawn with two components, then despawn | 13 ns |

## Worlds

`@derive(ecs.World)` covers each field that is a store of this package, a store of your own that
implements `ecs.World`, or another world. Other fields, like `score`, are left alone.

A `Tag` keeps no generations. If a handle may be out of date, ask `g.entities.is_alive(e)` before
using it with a tag, and before inserting a component.

## Licence

MIT
