// 最初の街。道路が少しと、線路の輪と、駅が2つ。住宅地は塗ってあるが家はまだ少ない
export function layoutInitialMap(grid) {
  const road = (i0, j0, i1, j1) => { for (let j = Math.min(j0, j1); j <= Math.max(j0, j1); j++) for (let i = Math.min(i0, i1); i <= Math.max(i0, i1); i++) { const t = grid.get(i, j); if (t) t.road = true; } };
  road(2, 24, 45, 24);   // 東西の大通り（川に橋）
  road(18, 6, 18, 42);   // 南北の通り
  road(9, 31, 28, 31);
  road(26, 12, 26, 38);
  road(9, 15, 28, 15);
  road(9, 15, 9, 31);
  const rail = (i0, j0, i1, j1) => { for (let j = Math.min(j0, j1); j <= Math.max(j0, j1); j++) for (let i = Math.min(i0, i1); i <= Math.max(i0, i1); i++) { const t = grid.get(i, j); if (t) t.rail = { kind: t.water ? 'bridge' : 'grade', y: 0 }; } };
  rail(5, 9, 31, 9); rail(5, 39, 31, 39); rail(5, 9, 5, 39); rail(31, 9, 31, 39);
  for (const t of grid.tiles) {
    if (t.i >= 7 && t.i <= 30 && t.j >= 11 && t.j <= 37 && !t.road && !t.rail && !t.water) t.zone = true;
  }
}
export function populateInitialMap(grid, buildings, stationName) {
  // 乗り物を売っている店（ここに行かないと買えない）
  for (const [type, i, j] of [['bikeshop', 19, 21], ['motoshop', 10, 26], ['dealer', 27, 19]]) {
    const t = grid.get(i, j); t.zone = false; buildings.place(t, type);
  }
  buildings.place(grid.get(14, 10), 'station', { name: stationName() });
  buildings.place(grid.get(22, 38), 'station', { name: stationName() });
  // 道路沿いに家を少し
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const t of grid.tiles) {
    if (t.zone && !t.building && grid.roadDirs(t).length && r() < 0.22) buildings.place(t, 'house');
  }
}
