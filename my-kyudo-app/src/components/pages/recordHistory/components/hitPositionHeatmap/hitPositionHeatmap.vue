<script setup lang="ts">
import { DIRECTIONS, useHitPositionHeatmap, type HitPoint } from './composable';

const props = defineProps<{
  points: HitPoint[];
  centerValue: number;
  centerRate?: number;
}>();

const {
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
} = useHitPositionHeatmap(props);
</script>

<template>
  <div class="hit-position-heatmap">
    <svg :viewBox="`0 0 ${SVG_SIZE} ${SVG_SIZE}`" class="target-svg" role="img" aria-label="月間の的中位置分析">
      <defs>
        <filter id="heat-blur" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
        <radialGradient id="heat-dot" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#F57C00" stop-opacity="0.5" />
          <stop offset="100%" stop-color="#F57C00" stop-opacity="0" />
        </radialGradient>
      </defs>

      <!-- 的 -->
      <circle :cx="SVG_CENTER" :cy="SVG_CENTER" :r="SVG_RADIUS" fill="#2f2f2f" />
      <circle :cx="SVG_CENTER" :cy="SVG_CENTER" :r="SVG_RADIUS * 0.85" fill="#fff" />
      <circle :cx="SVG_CENTER" :cy="SVG_CENTER" :r="SVG_RADIUS * 0.85 * 0.7" fill="#2f2f2f" />
      <circle :cx="SVG_CENTER" :cy="SVG_CENTER" :r="SVG_RADIUS * 0.85 * 0.7 * 0.85" fill="#fff" />
      <circle :cx="SVG_CENTER" :cy="SVG_CENTER" :r="SVG_RADIUS * 0.85 * 0.7 * 0.85 * 0.4" fill="#cfd3d6" />

      <!-- ヒートマップ -->
      <g filter="url(#heat-blur)">
        <circle
          v-for="(point, index) in points"
          :key="index"
          :cx="SVG_CENTER - SVG_RADIUS + point.x * SVG_RADIUS * 2"
          :cy="SVG_CENTER - SVG_RADIUS + point.y * SVG_RADIUS * 2"
          r="16"
          fill="url(#heat-dot)"
        />
      </g>

      <!-- 十字線 -->
      <line
        :x1="SVG_CENTER"
        :y1="SVG_CENTER - SVG_RADIUS"
        :x2="SVG_CENTER"
        :y2="SVG_CENTER + SVG_RADIUS"
        class="crosshair"
      />
      <line
        :x1="SVG_CENTER - SVG_RADIUS"
        :y1="SVG_CENTER"
        :x2="SVG_CENTER + SVG_RADIUS"
        :y2="SVG_CENTER"
        class="crosshair"
      />

      <!-- 方向別割合（ヒートマップと連動した色 + 射数） -->
      <template v-if="totalHits > 0">
        <text
          v-for="direction in DIRECTIONS"
          :key="direction"
          :x="textPositions[direction].x"
          :y="textPositions[direction].y"
          :class="['direction-label', { dominant: dominantDirection === direction }]"
          :style="{ fill: directionStyles[direction].fill, opacity: directionStyles[direction].opacity }"
          text-anchor="middle"
          dominant-baseline="middle"
        >
          <tspan :x="textPositions[direction].x" dy="-6">{{ directionStats[direction] }}%</tspan>
          <tspan :x="textPositions[direction].x" dy="18" class="direction-count">
            {{ directionCounts[direction] }}射
          </tspan>
        </text>
      </template>

      <!-- 中央 -->
      <text
        :x="SVG_CENTER"
        :y="props.centerRate != null ? SVG_CENTER - 8 : SVG_CENTER"
        text-anchor="middle"
        dominant-baseline="middle"
        class="center-value"
      >
        {{ animatedCenterValue }}
      </text>
      <text
        v-if="props.centerRate != null"
        :x="SVG_CENTER"
        :y="SVG_CENTER + 16"
        text-anchor="middle"
        dominant-baseline="middle"
        class="center-rate"
      >
        {{ Math.round(props.centerRate * 100) }}%
      </text>
    </svg>
  </div>
</template>

<style scoped>
.hit-position-heatmap {
  position: relative;
  width: 100%;
  max-width: 360px;
  margin: 0 auto;
}

.target-svg {
  display: block;
  width: 100%;
  height: auto;
}

.crosshair {
  stroke: #fff;
  stroke-width: 1;
  opacity: 0.5;
}

.direction-label {
  font-size: 20px;
  font-weight: 600;
  cursor: default;
  paint-order: stroke fill;
  stroke: #f4f4f4;
  stroke-width: 5px;
  stroke-linejoin: round;
}

.direction-label.dominant {
  font-weight: 700;
}

.direction-count {
  font-size: 11px;
  font-weight: 500;
  fill: #6b6b6b;
  opacity: 1;
}

.center-value {
  font-size: 40px;
  font-weight: 700;
  fill: #2f2f2f;
}

.center-rate {
  font-size: 13px;
  font-weight: 500;
  fill: #6b6b6b;
}
</style>
