# columns

Structure-of-arrays collections for Blood. Keep your ordinary row type, choose storage for individual fields and scan columns without reconstructing rows. Fields you leave out of the layout use standard vectors.

Tested on **Blood 0.0.23**. The library uses only the standard library and requests no host capabilities.

## Install

Run inside your Blood application.

```sh
blood pkg add github:Dava96/columns@v0.1.0
blood check
```

Commit the updated `package.blood` and `package.lock`. Blood resolves the package from the repository root. Use `columns.` directly in your source.

## Store a quantity in one byte

This shop accepts at most 255 units per order. It uses u64 for arithmetic and stores each quantity as a u8. The application supplies the conversion rules. The collection owns the vectors and keeps the fields aligned.

To try it in a fresh application, run `blood new shop`, enter the new folder, install columns and replace `main.blood` with this file.

```blood
namespace shop

@derive(Copy)
struct Order { quantity: u64, cents: u64 }

@derive(Copy)
struct Quantity {}

impl columns.Codec<u64,u8> for Quantity {
    fn accepts(x: u64) -> bool { x <= 255 }
    fn encode(x: u64) -> u8 { x.to_u8() }
    fn decode(x: u8) -> u64 { x.to_u64() }
}

@derive(columns.Layout)
struct Orders {
    row: Order,
    quantity: columns.Encoded<u8,Quantity>,
}

pub fn main() {
    let orders = Orders.new(capacity: 1000)
    assert orders.push(Order { quantity: 4, cents: 250 })
    assert !orders.push(Order { quantity: 256, cents: 100 })
    assert orders.get(0) is .Some(order) && order.quantity * order.cents == 1000

    let view = orders.view_of()
    assert view.quantity.values()[0] == 4u8
    assert view.cents[0] == 250
}

test "order storage" { main() }
```

Run `blood test --engine vm` or `blood run` with a native toolchain. The example exits silently on success.

## Choose a storage strategy

| Need | Use | Example |
| --- | --- | --- |
| A vector for every field | `columns.SoA` on the row or a layout with only `row` | [Plain orders](examples/quickstart/src/main.blood) |
| Each value converts independently | `columns.Codec` with `columns.Encoded` | [Byte quantities](examples/quickstart/src/quantities.blood) |
| Storage needs shared state or a custom query | `columns.Column` | [Running count of fulfilled orders](examples/quickstart/src/fulfilment.blood) |

The example providers live in the application. Mix them on one layout without registering a deriver. A rejected push or set leaves the collection unchanged. Use `orders.rejected_field(order)` to identify a refused value. Swap removal changes row order.

- [API guide](docs/API.md) covers constructors, borrowed views, updates and diagnostics.
- [Provider tutorial](examples/quickstart/README.md) shows how to implement, test and benchmark custom storage.
- [Codec benchmarks](examples/quickstart/CODEC_BENCHMARKS.md) compare equivalent implementations on one million orders.

## Develop locally

The root package is the library. The [quick start](examples/quickstart) is a separate workspace member with its own tests and benchmarks.

```sh
blood pkg lock
blood check
blood test --engine vm
blood show --expanded shop.Dashboard
```

With a native toolchain, run the guarded suite, example application and benchmarks.

```sh
blood test --release --guard
blood run --release shop.main
cd examples/quickstart
blood bench --samples 25 src/dashboard_bench.blood
blood bench --samples 25 src/bench.blood
```

## License

[MIT](LICENSE)
