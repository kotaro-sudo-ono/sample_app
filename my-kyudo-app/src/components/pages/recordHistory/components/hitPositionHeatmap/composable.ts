import { computed, ref, watch } from 'vue';
import { gsap } from 'gsap';

export type HitPoint = {
  x: number;
  y: number;
};

export type Direction = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';

export const DIRECTIONS: Direction[] = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'];

type DirectionStats = Record<Direction, number>;

type DirectionStyle = {
  fill: string;
  opacity: number;
};

export const SVG_SIZE = 360;
export const SVG_CENTER = 180;
export const SVG_RADIUS = 125;
const TEXT_OFFSET_RATIO = 1.2;

const HEAT_COLOR = { r: 245, g: 124, b: 0 };
const NEUTRAL_COLOR = { r: 58, g: 58, b: 58 };
const MIN_OPACITY = 0.5;
const MAX_OPACITY = 0.9;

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

  return {
    SVG_SIZE,
    SVG_CENTER,
    SVG_RADIUS,
    totalHits,
    directionCounts,
    directionStats,
    dominantDirection,
    directionStyles,
    textPositions,
    animatedCenterValue,
  };
};
