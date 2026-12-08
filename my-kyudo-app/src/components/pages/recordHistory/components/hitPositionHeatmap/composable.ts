import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { gsap } from 'gsap';

export type HitPoint = {
  x: number;
  y: number;
  arrowNumber: number;
};

export type ArrowNumberBreakdownEntry = {
  arrowNumber: number;
  percent: number;
};

export type DirectionTextLine = {
  key: string;
  text: string;
  cssClass: string;
  dy: number;
};

export type Direction = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';

export const DIRECTIONS: Direction[] = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'];

type DirectionStats = Record<Direction, number>;

type DirectionStyle = {
  fill: string;
  opacity: number;
};

export const SVG_SIZE = 400;
export const SVG_CENTER = 200;
export const SVG_RADIUS = 125;
const TEXT_OFFSET_RATIO = 1.3;
// 座標は的(直径260px)ではなく、的を囲む入力領域(300px)を基準に保存されている
const INPUT_AREA_RATIO = 300 / 260;

const HEAT_COLOR = { r: 245, g: 124, b: 0 };
const NEUTRAL_COLOR = { r: 58, g: 58, b: 58 };
const MIN_OPACITY = 0.5;
const MAX_OPACITY = 0.9;
const ARROWS_PER_SET = 4;

const normalizeArrowNumber = (arrowNumber: number): number => {
  return ((arrowNumber - 1) % ARROWS_PER_SET) + 1;
};

type HeatmapProps = {
  points: HitPoint[];
  centerValue: number;
  centerRate?: number;
};

const classifyDirection = (point: HitPoint): Direction => {
  const dx = point.x - 0.5;
  const dy = point.y - 0.5;
  if (dy < 0) {
    return dx >= 0 ? 'topRight' : 'topLeft';
  } else {
    return dx >= 0 ? 'bottomRight' : 'bottomLeft';
  }
};

const toSvgPosition = (coordinate: number): number => {
  return SVG_CENTER + (coordinate - 0.5) * SVG_RADIUS * 2 * INPUT_AREA_RATIO;
};

const isTopDirection = (direction: Direction): boolean => {
  return direction === 'topLeft' || direction === 'topRight';
};

type RelativeLine = {
  key: string;
  text: string;
  cssClass: string;
  relDy: number;
};

const buildDirectionLines = (
  direction: Direction,
  percent: number,
  count: number,
  breakdownEntries: ArrowNumberBreakdownEntry[]
): DirectionTextLine[] => {
  const relativeLines: RelativeLine[] = [
    { key: 'percent', text: `${percent}%`, cssClass: '', relDy: -6 },
    { key: 'count', text: `${count}射`, cssClass: 'direction-count', relDy: 18 },
    ...breakdownEntries.map((entry) => ({
      key: `arrow-${entry.arrowNumber}`,
      text: `${entry.arrowNumber}本 ${entry.percent}%`,
      cssClass: 'direction-breakdown',
      relDy: 18,
    })),
  ];

  if (isTopDirection(direction)) {
    return relativeLines.map((line) => ({ key: line.key, text: line.text, cssClass: line.cssClass, dy: line.relDy }));
  }

  // 下側の象限はキャンバス外にはみ出さないよう、中心方向(上方向)に積み上げるため位置を反転する
  let cumulative = 0;
  const withAbsolute = relativeLines.map((line) => {
    cumulative += line.relDy;
    return { ...line, absolute: -cumulative };
  });
  withAbsolute.sort((lineA, lineB) => lineA.absolute - lineB.absolute);

  let previousAbsolute = 0;
  return withAbsolute.map((line) => {
    const dy = line.absolute - previousAbsolute;
    previousAbsolute = line.absolute;
    return { key: line.key, text: line.text, cssClass: line.cssClass, dy };
  });
};

const mixColor = (ratio: number): string => {
  const t = Math.min(1, Math.max(0, ratio));
  const r = Math.round(NEUTRAL_COLOR.r + (HEAT_COLOR.r - NEUTRAL_COLOR.r) * t);
  const g = Math.round(NEUTRAL_COLOR.g + (HEAT_COLOR.g - NEUTRAL_COLOR.g) * t);
  const b = Math.round(NEUTRAL_COLOR.b + (HEAT_COLOR.b - NEUTRAL_COLOR.b) * t);
  return `rgb(${r}, ${g}, ${b})`;
};

export const useHitPositionHeatmap = (props: HeatmapProps) => {
  const totalHits = computed(() => props.points.length);

  const directionCounts = computed<DirectionStats>(() => {
    const counts: DirectionStats = { topLeft: 0, topRight: 0, bottomLeft: 0, bottomRight: 0 };
    props.points.forEach((point) => {
      counts[classifyDirection(point)] += 1;
    });
    return counts;
  });

  const directionStats = computed<DirectionStats>(() => {
    const total = totalHits.value;
    const counts = directionCounts.value;
    if (total === 0) {
      return { topLeft: 0, topRight: 0, bottomLeft: 0, bottomRight: 0 };
    }
    return {
      topLeft: Math.round((counts.topLeft / total) * 100),
      topRight: Math.round((counts.topRight / total) * 100),
      bottomLeft: Math.round((counts.bottomLeft / total) * 100),
      bottomRight: Math.round((counts.bottomRight / total) * 100),
    };
  });

  const directionArrowBreakdown = computed<Record<Direction, ArrowNumberBreakdownEntry[]>>(() => {
    const breakdown: Record<Direction, ArrowNumberBreakdownEntry[]> = {
      topLeft: [],
      topRight: [],
      bottomLeft: [],
      bottomRight: [],
    };
    const pointsByDirection: Record<Direction, HitPoint[]> = {
      topLeft: [],
      topRight: [],
      bottomLeft: [],
      bottomRight: [],
    };
    props.points.forEach((point) => {
      pointsByDirection[classifyDirection(point)].push(point);
    });
    DIRECTIONS.forEach((direction) => {
      const pointsInDirection = pointsByDirection[direction];
      const total = pointsInDirection.length;
      if (total === 0) {
        return;
      }
      const countByArrowNumber = new Map<number, number>();
      pointsInDirection.forEach((point) => {
        const normalizedArrowNumber = normalizeArrowNumber(point.arrowNumber);
        countByArrowNumber.set(normalizedArrowNumber, (countByArrowNumber.get(normalizedArrowNumber) ?? 0) + 1);
      });
      breakdown[direction] = Array.from(countByArrowNumber.entries())
        .map(([arrowNumber, count]) => ({ arrowNumber, percent: Math.round((count / total) * 100) }))
        .sort((entryA, entryB) => entryA.arrowNumber - entryB.arrowNumber);
    });
    return breakdown;
  });

  const directionLines = computed<Record<Direction, DirectionTextLine[]>>(() => {
    const lines = {} as Record<Direction, DirectionTextLine[]>;
    DIRECTIONS.forEach((direction) => {
      lines[direction] = buildDirectionLines(
        direction,
        directionStats.value[direction],
        directionCounts.value[direction],
        directionArrowBreakdown.value[direction]
      );
    });
    return lines;
  });

  const dominantDirection = computed<Direction | null>(() => {
    if (totalHits.value === 0) {
      return null;
    }
    const stats = directionStats.value;
    return DIRECTIONS.reduce((best, direction) => (stats[direction] > stats[best] ? direction : best), DIRECTIONS[0]);
  });

  const directionStyles = computed<Record<Direction, DirectionStyle>>(() => {
    const stats = directionStats.value;
    const styles = {} as Record<Direction, DirectionStyle>;
    DIRECTIONS.forEach((direction) => {
      const ratio = stats[direction] / 100;
      styles[direction] = {
        fill: mixColor(ratio),
        opacity: MIN_OPACITY + (MAX_OPACITY - MIN_OPACITY) * ratio,
      };
    });
    return styles;
  });

  const textPositions: Record<Direction, { x: number; y: number }> = {
    topLeft: { x: SVG_CENTER - SVG_RADIUS * TEXT_OFFSET_RATIO, y: SVG_CENTER - SVG_RADIUS * TEXT_OFFSET_RATIO },
    topRight: { x: SVG_CENTER + SVG_RADIUS * TEXT_OFFSET_RATIO, y: SVG_CENTER - SVG_RADIUS * TEXT_OFFSET_RATIO },
    bottomLeft: { x: SVG_CENTER - SVG_RADIUS * TEXT_OFFSET_RATIO, y: SVG_CENTER + SVG_RADIUS * TEXT_OFFSET_RATIO },
    bottomRight: { x: SVG_CENTER + SVG_RADIUS * TEXT_OFFSET_RATIO, y: SVG_CENTER + SVG_RADIUS * TEXT_OFFSET_RATIO },
  };

  const animatedCenterValue = ref(0);
  const tweenTarget = { value: 0 };
  watch(
    () => props.centerValue,
    (newValue) => {
      gsap.to(tweenTarget, {
        value: newValue,
        duration: 0.8,
        ease: 'power2.out',
        onUpdate: () => {
          animatedCenterValue.value = Math.round(tweenTarget.value);
        },
      });
    },
    { immediate: true }
  );

  onBeforeUnmount(() => {
    gsap.killTweensOf(tweenTarget);
  });

  return {
    SVG_SIZE,
    SVG_CENTER,
    SVG_RADIUS,
    toSvgPosition,
    totalHits,
    directionCounts,
    directionStats,
    directionArrowBreakdown,
    directionLines,
    dominantDirection,
    directionStyles,
    textPositions,
    animatedCenterValue,
  };
};
