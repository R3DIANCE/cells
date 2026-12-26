# Choosing, testing and benchmarking a column

The [application manifest](package.blood) lists exactly one dependency, `columns`. The application defines both examples. Blood's standard library supplies vectors, seeded test data and the benchmark runner. This guide was tested on Blood 0.0.23.

## Choose by asking what a write has to know

| What does the application need? | Use | Who manages storage? |
| --- | --- | --- |
| Ordinary field access and scans | Default vector | The derive |
| Convert each valid quantity independently from u64 to u8 | `columns.Codec<u64,u8>` | `columns.Encoded` owns the vector |
| Keep the number of fulfilled orders up to date as rows change | `columns.Column<bool>` | Your implementation owns the flags and count |

Start with a vector. If a single value contains everything you need to encode and decode it, use Codec. If you need the old value, a shared index, variable-length storage or a query across rows, use Column. You can choose separately for each field.

## Run the examples

From the workspace root with Blood on PATH, run these commands. The executable exits silently when its assertions pass.

```sh
blood pkg lock
blood test --engine vm examples/quickstart
blood show --expanded shop.Dashboard
```

With a native toolchain, also run the guarded tests and the executable.

```sh
blood test --release --guard examples/quickstart
blood run --release shop.main
```

The [plain order](src/main.blood) keeps quantity, fulfilled and cents as ordinary values. The [dashboard](src/fulfilment.blood) selects providers for the first two fields. The row type and the remaining cents vector stay the same.

```blood
@derive(columns.Layout)
struct Dashboard {
    row: Order,
    quantity: columns.Encoded<u8,quantities.Quantity>,
    fulfilled: Fulfilment,
}

let orders = Dashboard.new(capacity: 3)
assert orders.push(.{ quantity: 1, fulfilled: true, cents: 200 })
assert orders.view_of().fulfilled.completed() == 1
```

`shop` and `quantities` are source namespaces in the application. Only `columns` comes from the library.

## 1. Encode a single quantity

The shop accepts quantities from 0 through 255. It calculates totals in u64. A byte suffices for storage. Put the codec in application code, as in [quantities.blood](src/quantities.blood).

```blood
@derive(Copy)
struct Quantity {}

impl columns.Codec<u64,u8> for Quantity {
    fn accepts(x: u64) -> bool { x <= 255 }
    fn encode(x: u64) -> u8 { x.to_u8() }
    fn decode(x: u8) -> u64 { x.to_u64() }
}
```

The layout takes `columns.Encoded<u8,quantities.Quantity>`. The first argument is the stored type. The layout infers the logical type from the row. A call to `get` returns the original u64. A call to `orders.view_of().quantity.values()` borrows the encoded bytes. Finish using the view before editing the collection.

### Test your codec

In the namespace that defines Quantity, add a test like this one.

```blood
test "quantity boundaries" {
    columns.assert_codec<u64,u8,Quantity>([0,1,127,128,255],[256,std.u64.MAX])
}
```

Replace the types and samples with your own. The first list contains accepted inputs. The second contains rejected inputs. Include the values on both sides of a boundary. For a small domain, enumerate it. The [diagnostic tests](src/diagnostics.blood) check all 256 legal quantities and exercise a codec that silently loses its high bit.

- **Bad data.** If `orders.push(row)` returns false, inspect `orders.rejected_field(row)`. For a failed set, check the index as well.
- **Bad conversion.** A failed round trip means the decoded value differs from the input. The test message gives the zero-based fixture index. Keep the failing value as a regression test.
- **No space saving.** Use `columns.check_codec` to compare logical and stored element sizes and inspect `size.advice()`. Heap allocations and query cost need separate measurements.

## 2. Maintain a count across rows

A dashboard frequently asks how many orders are fulfilled. Scanning the flags gives the correct answer. For frequent queries you might maintain a count instead. A change from true to true must leave the count alone. A change from true to false must decrement it. The new value alone cannot answer that question.

The complete [Fulfilment provider](src/fulfilment.blood) stores a vector of flags and one counter. Its invariant is simple. After every operation the counter equals the number of true flags.

| Operation | What to preserve |
| --- | --- |
| Construct | Start empty. Pass the shared capacity hint to the vector. |
| size and read | Report the logical row count and the flag at the requested index. |
| accepts | Answer without changing the provider. Here both boolean values are valid. |
| add | Append once and count the incoming flag. |
| write | Compare old and new flags. Adjust the count only when they differ. |
| erase | Subtract the outgoing flag and swap the tail into its place. The tail was already counted. |
| reset | Clear the flags and zero the count so the provider can be reused. |

Use `@columns.SoA(with_capacity)` and implement `columns.WithCapacity` to participate in `Dashboard.new(capacity: 3)`. The [constructor guide](../../docs/API.md#author-a-provider) covers provider-specific settings.

### Test your column against a vector

First write a short deterministic story. The [dashboard test](src/fulfilment.blood) rejects an invalid quantity, checks every column for unwanted changes, removes a middle row whose flag differs from the tail and reuses the collection after clear.

Then adapt [model_tests.blood](src/model_tests.blood). It uses only `std.tape.fresh(seed)` and a `Vec<Order>`. For each of 128 edits it compares acceptance, length, every decoded row and the running count. The reference computes its count with a fresh scan and models removal by copying the tail and truncating. This gives the test an independent way to catch a bad counter or a shifted row.

1. Substitute your row and layout in the test and reference vector.
2. Generate both legal and illegal inputs. Compute expected acceptance from the application rule independently of your provider.
3. Check all logical fields and any extra query your provider exposes after every edit.
4. Run more seeds, replay a failure with the reported seed and reduce it to a focused test.

```sh
blood test --engine vm -k "dashboard edits" --seeds 0:64
blood test --engine vm -k "dashboard edits" --seed 0
```

For a useful fault injection, temporarily skip the decrement in erase in a scratch copy. With Blood 0.0.23 and seed 0, this produced `wrong count at step 6` even though the decoded rows were still correct. Restore the decrement before timing.

## 3. Benchmark the decision you need to make

The [dashboard benchmark](src/dashboard_bench.blood) asks when the work of maintaining a count pays off. Scanned and Dashboard share the row, quantity codec, default cents vector, capacity hint and sequence of writes. Only the fulfilled column changes. Scanned counts by walking a borrowed slice. Dashboard reads the maintained count.

From the workspace root, use a native release toolchain.

```sh
blood test --release --guard -k "dashboard benchmark paths"
cd examples/quickstart
blood bench --samples 25 src/dashboard_bench.blood
```

For the separate question of overhead from the Codec adapter, [bench.blood](src/bench.blood) implements exactly the same quantity policy twice. See [the five-run comparison](CODEC_BENCHMARKS.md) for construction, sequential and scattered reads, writes and scans.

```sh
# From examples/quickstart
blood bench --samples 25 src/bench.blood
blood bench --samples 5 -k build src/bench.blood
```

### Adapt the benchmark

Copy a matched pair of functions into your own application. Use the same inputs, checks and capacity hint for both. This is the timed loop for ten queries per batch.

```blood
pub fn bench_ten_queries_count(mut b: std.perf.Bencher) -> u64 {
    let rows = build_count(ROWS)
    assert rows.view_of().fulfilled.completed() == 37000
    let sum = 0u64
    let salt = 0u64
    while b.step() {
        sum += batch_count(mut rows,EDITS,EDITS / 10,salt)
        salt = (salt + 17) % 100
    }
    return sum
}
```

- **Choose a baseline.** Use a normal vector for a new representation. Use an equivalent hand-written Column to isolate Codec overhead. Change one decision at a time.
- **Check equivalence.** Compare both paths to known results before timing. The dashboard benchmark test checks query sums and final counts for several write patterns. If you change the generator, update the expected count too.
- **Place setup deliberately.** Build inside `b.step()` to time construction. Build once before the loop to measure work on an existing collection. Return a checksum of the work and vary the inputs for repeated writes.
- **Use representative data.** Match your expected row count, distribution and reads per write. Try clustered and scattered access. In this example the stride must remain coprime to the row count to visit distinct indices, and the query interval must be positive.
- **Read the units.** One iteration here is an entire batch. Divide nanoseconds by 1,000 for microseconds per batch. Compare medians over several runs, examine p95 for variation and remember that peak RSS includes the process. Measure construction separately if you rebuild often.

### Example measurement

One 25-sample run on Blood 0.0.23, Linux x86-64 under WSL, native -O3. Both layouts start with 100,000 preallocated orders and 37,000 fulfilled flags. Each edit batch replaces 10,000 scattered rows with a changing pattern. The query count is the number of times the dashboard reads the total during that batch.

| Work per iteration | Scan median µs | Maintain count median µs |
| --- | ---: | ---: |
| Build 100,000 rows | 131.24 | 132.96 |
| 10,000 edits only | 50.84 | 56.01 |
| Edits and 1 query | 54.66 | 55.40 |
| Edits and 10 queries | 86.63 | 55.81 |
| Edits and 100 queries | 417.82 | 55.69 |

The plain vector had the lower write cost. At one query the two measurements were close. At ten queries the counter saved about 31 µs per batch. That is evidence for keeping a counter on a frequently refreshed dashboard. Run the pair on your expected workload before accepting the extra state and maintenance work.
