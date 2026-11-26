// The still is captured from this orthographic scene after the settling pass.
export const drawingWidth = 600;
export const drawingHeight = 480;
type Point = [number, number];
type Stroke = { points: Point[]; color?: string; fill?: string; opacity?: number; layer: number };
export function documentDrawing() {
  const strokes: Stroke[] = [];
  const gridPoint = (u: number, v: number): Point => [
    276 + u * 0.78 - v * 0.7,
    179 + u * 0.37 + v * 0.49,
  ];
  for (let offset = 0; offset <= 360; offset += 24) {
    const color = offset % 96 === 0 ? "#4a75b7" : "#294875";
    strokes.push(
      { points: [gridPoint(offset, 0), gridPoint(offset, 360)], color, layer: 0 },
      { points: [gridPoint(0, offset), gridPoint(360, offset)], color, layer: 0 },
    );
  }
  for (let band = 0; band < 11; band++) {
    const radius = 1 - band * 0.056;
    const points: Point[] = Array.from({ length: 40 }, (_, index) => {
      const angle = index * Math.PI / 20;
      return [300 + radius * 177 * Math.cos(angle), 333 + radius * 82 * Math.sin(angle)];
    });
    strokes.push({ points, fill: "#030916", opacity: 0.09, layer: 0.5 });
  }
  for (let page = 0; page < 3; page++) {
    const layer = 2 + page * 4;
    function point(u: number, v: number): Point {
      return [
        304 + u * 0.78 - v * 0.7 + page * 3,
        194 + u * 0.37 + v * 0.49 - page * 50,
      ];
    }
    function shape(coords: Point[], color: string, fill?: string) {
      strokes.push({
        points: coords.map(([u, v]) => point(u, v)),
        color,
        fill,
        layer: layer + (fill ? 0 : 1),
      });
    }
    const edge = ["#4c6a9a", "#6e91ce", "#8eafff"][page];
    const corners: Point[] = [[0, 0], [218, 0], [242, 24], [242, 280], [0, 280], [0, 0]];
    strokes.push({
      points: corners.map(([u, v]) => {
        const [x, y] = point(u, v);
        return [x + 1, y + 8];
      }),
      fill: "#101c33",
      color: "#436296",
      layer: layer - 0.4,
    });
    shape(corners,
      edge,
      ["#11203a", "#152a48", "#193251"][page],
    );
    shape(
      [
        [218, 0],
        [218, 24],
        [242, 24],
      ],
      edge,
    );
    if (page === 2) {
      shape(
        [
          [21, 31],
          [49, 31],
          [49, 59],
          [21, 59],
          [21, 31],
        ],
        "#ff75b8",
        "#662d50",
      );
      shape(
        [
          [60, 36],
          [156, 36],
        ],
        "#d0dcea",
      );
      shape(
        [
          [60, 49],
          [121, 49],
        ],
        "#8aa1bc",
      );
      shape(
        [
          [21, 78],
          [220, 78],
        ],
        "#a4bad3",
      );
      for (const [y, width] of [
        [97, 79],
        [113, 129],
        [129, 103],
      ])
        shape(
          [
            [21, y],
            [21 + width, y],
          ],
          "#8ba3bf",
        );
      shape(
        [
          [21, 154],
          [219, 154],
          [219, 218],
          [21, 218],
          [21, 154],
        ],
        "#708aa8",
      );
      for (const y of [175, 197])
        shape(
          [
            [21, y],
            [219, y],
          ],
          "#708aa8",
        );
      shape([[4, 139], [238, 139]], "#ff4fa3");
      shape(
        [
          [146, 154],
          [146, 218],
        ],
        "#708aa8",
      );
      shape(
        [
          [161, 243],
          [175, 254],
          [204, 230],
        ],
        "#ff75b8",
      );
      shape(
        [
          [21, 251],
          [91, 251],
        ],
        "#bdcada",
      );
    }
  }
  return strokes;
}
