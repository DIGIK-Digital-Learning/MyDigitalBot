"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import useElementSize from "../hooks/useElementSize";
import { fullDay, niceCeil, shortDay, toDate } from "../lib/analytics.metrics";
import styles from "../analytics.module.css";

/**
 * Gráfico de linha em SVG com grelha, eixos e leitura ao passar o rato.
 * Com `fill`, ocupa a altura do contentor em vez de uma altura fixa.
 */
export default function LineChart({
  points,
  locale,
  format,
  tone = "brand",
  height: fixedHeight = 190,
  detailed = false,
  fill = false,
}) {
  const t = useTranslations("Analytics");
  const [containerRef, size] = useElementSize();
  const [hoverIndex, setHoverIndex] = useState(null);

  const width = size.width;
  const height = fill ? size.height : fixedHeight;

  const count = points.length;
  const values = points.map((point) => point.value);
  const rawMax = Math.max(0, ...values);
  const hasData = rawMax > 0;

  const pad = { top: 12, right: 12, bottom: 26, left: detailed ? 48 : 40 };
  const innerWidth = Math.max(0, width - pad.left - pad.right);
  const innerHeight = Math.max(0, height - pad.top - pad.bottom);
  const max = niceCeil(rawMax);

  const x = (index) =>
    pad.left + (count > 1 ? (index / (count - 1)) * innerWidth : innerWidth / 2);
  const y = (value) => pad.top + innerHeight - (value / max) * innerHeight;

  const linePath = points
    .map((point, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`)
    .join(" ");
  const areaPath = count
    ? `${linePath} L${x(count - 1).toFixed(1)},${(pad.top + innerHeight).toFixed(1)} L${x(0).toFixed(1)},${(pad.top + innerHeight).toFixed(1)} Z`
    : "";

  const ticks = max % 2 === 0 ? [0, max / 2, max] : [0, max];
  const labelStep = Math.max(1, Math.ceil(count / (detailed ? 12 : 6)));
  const labelIndexes = points.map((_, index) => index).filter((index) => index % labelStep === 0);

  function handleMove(event) {
    if (!count || !innerWidth) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left - pad.left) / innerWidth;
    const index = Math.round(ratio * (count - 1));
    setHoverIndex(Math.min(count - 1, Math.max(0, index)));
  }

  const hovered = hoverIndex !== null && points[hoverIndex] ? points[hoverIndex] : null;
  const hoverX = hovered ? x(hoverIndex) : 0;
  const tooltipSide = hoverX < 110 ? "start" : hoverX > width - 110 ? "end" : "middle";

  return (
    <div
      ref={containerRef}
      className={styles.lineChart}
      style={fill ? undefined : { height }}
      data-tone={tone}
    >
      {width > 0 && height > 0 && count > 0 ? (
        <svg
          width={width}
          height={height}
          role="img"
          onMouseMove={handleMove}
          onMouseLeave={() => setHoverIndex(null)}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                className={styles.lcGrid}
                x1={pad.left}
                x2={width - pad.right}
                y1={y(tick)}
                y2={y(tick)}
              />
              <text className={styles.lcAxis} x={pad.left - 8} y={y(tick) + 4} textAnchor="end">
                {format(tick)}
              </text>
            </g>
          ))}
          {labelIndexes.map((index) => (
            <text
              key={index}
              className={styles.lcAxis}
              x={x(index)}
              y={height - 8}
              textAnchor={index === 0 ? "start" : index >= count - labelStep ? "end" : "middle"}
            >
              {shortDay(toDate(points[index].date), locale)}
            </text>
          ))}
          {hasData ? (
            <>
              <path className={styles.lcArea} d={areaPath} />
              <path className={styles.lcLine} d={linePath} />
            </>
          ) : (
            <path className={styles.lcFlat} d={linePath} />
          )}
          {hovered ? (
            <g>
              <line
                className={styles.lcCursor}
                x1={hoverX}
                x2={hoverX}
                y1={pad.top}
                y2={pad.top + innerHeight}
              />
              <circle className={styles.lcDot} cx={hoverX} cy={y(hovered.value)} r={4} />
            </g>
          ) : null}
        </svg>
      ) : null}
      {hovered ? (
        <div
          className={styles.lcTooltip}
          data-side={tooltipSide}
          style={{ left: hoverX, top: y(hovered.value) - 12 }}
        >
          <span>{fullDay(toDate(hovered.date), locale)}</span>
          <strong>{format(hovered.value)}</strong>
        </div>
      ) : null}
      {!hasData && width > 0 ? <p className={styles.lcEmpty}>{t("trends.empty")}</p> : null}
    </div>
  );
}
