# Nested placements on Linux

Every node in a chain references the same empty mesh. Parents follow their children in the input. This isolates repair of parent links and the calculation of world transforms. It excludes file decoding, tessellation and rendering.

| Nodes | Rust ms | Blood ms | Rust time / Blood time | Rust MiB | Blood MiB |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 128 | 0.11169 | 0.00528 | 21.15× | 2.04 | 1.82 |
| 512 | 1.61848 | 0.02057 | 78.68× | 2.02 | 1.95 |
| 2,048 | 25.77899 | 0.07636 | 337.62× | 2.52 | 2.33 |
| 8,192 | 408.62303 | 0.30627 | 1,334.19× | 4.46 | 4.21 |
| 100,000 | — | 5.54413 | — | — | 31.43 |
| 1,000,000 | — | 88.46838 | — | — | 299.29 |

[All 80 samples](linux.csv) use eight fresh processes per implementation and size, pinned to one core of a four-vCPU AMD EPYC Linux VM. The order reversed each round. Times and peak process memory are medians. The Rust series stops at 8,192 because the original parent walk takes quadratic time on this chain. A dash means unmeasured.

## Reproduce

Build with Blood 0.0.24 from the repository root.

```sh
blood pkg fetch
blood build bench/hierarchy --release -o /tmp/hierarchy
for n in 128 512 2048 8192 100000 1000000
do
  taskset -c 2 /usr/bin/time -f '%M' /tmp/hierarchy "$n"
done
```

Use [acadrust 0.6.9](https://github.com/hakanaktt/acadrust/tree/198c1e27) with the import feature, rustc 1.100.1 and Cargo release settings. Node i has parent i + 1 except for the last node, which has no parent. All names are empty. All mesh indices are zero. The local matrix translates by (1, i mod 5, 0). Time `Scene::sanitize` followed by `Scene::instances` against `solid.interchange.placements`. Keep setup and destruction outside the timer. Check the output count and the sum of world X plus three times world Y after timing.

## Cost and correctness

A node has at most one parent. Each connected component therefore ends at a root or a cycle, the structure of a [functional digraph](https://arxiv.org/abs/2608.27145). Ordered inputs need one directional sweep after validation. For arbitrary order, Cadaver follows unresolved parents, breaks cycles at the lowest node index, then works back toward the starting node. The lowest index already cut on the path determines which earlier descendants would also have been cut by the reference traversal. Each node enters and leaves the traversal once. Time and space are linear in node count. Producing one matrix per node already requires linear work.

All 126,125 parent assignments for one through six nodes agreed with the reference on repaired parent and mesh links, reflected X scale, and both translation components. This is a bounded check.
