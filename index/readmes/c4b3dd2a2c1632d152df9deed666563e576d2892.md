# threads2

Threads for [`physics2`](https://github.com/R3DIANCE/blood-physics/tree/main/physics2): the layer
`Pool`, through which `World.step_with` hands its work to `std.tasks`. It is a package of its own so
that projects that step on one thread need not grant access to threads.

```sh
blood pkg add github:R3DIANCE/blood-physics@v0.2.0 --path physics2
blood pkg add github:R3DIANCE/blood-physics@v0.2.0 --path threads2 --caps=Scheduler
blood pkg add github:R3DIANCE/blood-physics@v0.2.0 --path core --name physics
blood pkg add math
```

The `caps` in the program's own `package.blood` need `.Scheduler` as well.

```blood
fn main() needs { std.sys.Stdio } fails { physics.Refused, std.sys.IoError } {
    let w = physics2.World.new(physics2.WorldDef {})
    let ground = w.add_body(physics2.BodyDef { kind: .Static })?
    let _ = w.add_shape(ground, physics2.box(100.0, 0.5), physics2.ShapeDef {})?
    for i in 0..2000u64 {
        let p = math.Vec2 { x: 1.1 * (i % 100).to_f32() - 55.0, y: 1.0 + 1.1 * (i / 100).to_f32() }
        let b = w.add_body(physics2.BodyDef { pose: physics2.Pose { p: p } })?
        let _ = w.add_shape(b, physics2.box(0.5, 0.5), physics2.ShapeDef {})?
    }
    provide { std.tasks.PoolTasks, threads2.Pool } {
        // At most this many threads. Keep the crew: it holds the lists they work with.
        let crew = physics2.Crew.new(4)
        for _ in 0..60u64 { let _ = w.step_with(mut crew, 1.0 / 60.0) }
    }
    std.sys.Stdio.write_out("${w.counts().touching} pairs touch\n")?
}
```

With the same calls the world ends in the same bits as with `World.step`, whatever the number of
threads. To use a scheduler of your own instead, write a layer for `physics2.Hands`; `pool.blood`
shows how, in 30 lines.
