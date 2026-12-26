# threads3

Threads for [`physics3`](https://github.com/R3DIANCE/blood-physics/tree/main/physics3): the layer
`Pool`, through which `World.step_with` hands its work to `std.tasks`. It is a package of its own so
that projects that step on one thread need not grant access to threads.

```sh
blood pkg add github:R3DIANCE/blood-physics@v0.2.0 --path physics3
blood pkg add github:R3DIANCE/blood-physics@v0.2.0 --path threads3 --caps=Scheduler
blood pkg add github:R3DIANCE/blood-physics@v0.2.0 --path core --name physics
blood pkg add math
```

The `caps` in the program's own `package.blood` need `.Scheduler` as well.

```blood
fn main() needs { std.sys.Stdio } fails { physics.Refused, std.sys.IoError } {
    let w = physics3.World.new(physics3.WorldDef {})
    let ground = w.add_body(physics3.BodyDef { kind: .Static })?
    let _ = w.add_shape(ground, physics3.box(40.0, 0.5, 40.0), physics3.ShapeDef {})?
    for i in 0..2000u64 {
        let p = math.Vec3 { x: 1.1 * (i % 20).to_f32() - 11.0, y: 1.0 + 1.1 * (i / 400).to_f32(), z: 1.1 * ((i / 20) % 20).to_f32() - 11.0 }
        let b = w.add_body(physics3.BodyDef { pose: physics3.Pose { p: p } })?
        let _ = w.add_shape(b, physics3.box(0.5, 0.5, 0.5), physics3.ShapeDef {})?
    }
    provide { std.tasks.PoolTasks, threads3.Pool } {
        // At most this many threads. Keep the crew: it holds the lists they work with.
        let crew = physics3.Crew.new(4)
        for _ in 0..60u64 { let _ = w.step_with(mut crew, 1.0 / 60.0) }
    }
    std.sys.Stdio.write_out("${w.counts().touching} pairs touch\n")?
}
```

With the same calls the world ends in the same bits as with `World.step`, whatever the number of
threads. To use a scheduler of your own instead, write a layer for `physics3.Hands`; `pool.blood`
shows how, in 30 lines.
