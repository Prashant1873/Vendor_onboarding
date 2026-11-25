// Orthographic projection of three staggered sheets, shared by the static and live drawings.
type Point = [number, number];
type Stroke = { points: Point[]; color: string; fill?: string; layer: number };
export function documentDrawing() {
  const strokes: Stroke[] = [];
  for (let page = 0; page < 3; page++) {
    const layer = page * 4;
    function point(u: number, v: number): Point {
      return [
        298 + u * 0.78 - v * 0.7 + page * 3,
        194 + u * 0.37 + v * 0.49 - page * 48,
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
    const edge = ["#526985", "#7990ac", "#c7d4e4"][page];
    shape(
      [
        [0, 0],
        [218, 0],
        [242, 24],
        [242, 280],
        [0, 280],
        [0, 0],
      ],
      edge,
      ["#11213a", "#162840", "#1c3049"][page],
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
