import { colorEffects } from "./effects";
import { memo, type ReactNode } from "react";
import {
  alphaMaskId,
  alphaGradientId,
  localMaskMatrix,
  alphaGradientAttrs,
  maskPadding,
} from "./alphaMask";
import { Shape, polygonPoints, pathData } from "./model";
import { scaledTextPath, textPathId } from "./textPath";
import { richLines, runDecoration, styledSpans } from "./richText";
import { clipData, clipId } from "./clipping";
import { fillValue, gradientId } from "./format";
import {
  shapeTransform,
  gradientAttributes,
  hasEffect,
  effectId,
  textLayout,
} from "./renderStyle";
export const Artwork = memo(function Artwork({ s }: { s: Shape }) {
  const f = s.fill,
    a = s.appearance,
    t = textLayout(s),
    shadow = a?.shadow,
    padding =
      Math.max(
        1,
        (a?.blur ?? 0) * 4,
        shadow
          ? Math.max(Math.abs(shadow.x), Math.abs(shadow.y)) + shadow.blur * 4
          : 0,
      ) + s.strokeWidth;
  const content =
    s.kind === "rect" ? (
      <rect width={s.w} height={s.h} rx={s.radius} />
    ) : s.kind === "ellipse" ? (
      <ellipse cx={s.w / 2} cy={s.h / 2} rx={s.w / 2} ry={s.h / 2} />
    ) : s.kind === "line" ? (
      <line x2={s.w} y2={s.h} />
    ) : s.kind === "polygon" || s.kind === "star" ? (
      <polygon
        points={polygonPoints(
          s.w,
          s.h,
          s.kind === "star" ? 5 : 6,
          s.kind === "star",
        )
          .map((p) => p.x + "," + p.y)
          .join(" ")}
      />
    ) : s.kind === "path" ? (
      <path
        d={pathData(s)}
        fillRule={s.regions?.length || s.evenOdd ? "evenodd" : "nonzero"}
      />
    ) : s.kind === "image" ? (
      <image
        href={s.imageData}
        width={s.w}
        height={s.h}
        preserveAspectRatio="none"
      />
    ) : (
      <text
        fontSize={s.fontSize}
        fontFamily={t.family}
        fontWeight={t.weight}
        fontStyle={t.italic ? "italic" : "normal"}
        textAnchor={t.anchor as "start" | "middle" | "end"}
        letterSpacing={t.letterSpacing}
        textDecoration={t.decoration}
      >
        {s.textPath ? (
          <textPath
            href={`#${textPathId(s.id)}`}
            startOffset={`${s.textPath.offset * 100}%`}
          >
            {s.textRuns?.length
              ? styledSpans(s).map((r, i) => (
                  <tspan
                    key={i}
                    fontFamily={r.family}
                    fontSize={r.fontSize}
                    fontWeight={r.weight}
                    fontStyle={r.italic ? "italic" : "normal"}
                    fill={r.color}
                    fillOpacity={r.opacity}
                    letterSpacing={r.letterSpacing}
                    textDecoration={runDecoration(r)}
                  >
                    {r.text.replace(/\r?\n/g, " ")}
                  </tspan>
                ))
              : s.text.replace(/\r?\n/g, " ")}
          </textPath>
        ) : s.textRuns?.length ? (
          richLines(s).map((line, i) => (
            <tspan
              key={i}
              x={t.x}
              y={s.fontSize + i * s.fontSize * t.lineHeight}
            >
              {line.map((r, j) => (
                <tspan
                  key={j}
                  fontFamily={r.family}
                  fontSize={r.fontSize}
                  fontWeight={r.weight}
                  fontStyle={r.italic ? "italic" : "normal"}
                  fill={r.color}
                  fillOpacity={r.opacity}
                  letterSpacing={r.letterSpacing}
                  textDecoration={runDecoration(r)}
                >
                  {r.text}
                </tspan>
              ))}
            </tspan>
          ))
        ) : (
          t.lines.map((line, i) => (
            <tspan
              key={i}
              x={t.x}
              y={s.fontSize + i * s.fontSize * t.lineHeight}
            >
              {line}
            </tspan>
          ))
        )}
      </text>
    );
  return (
    <g
      transform={shapeTransform(s)}
      clipPath={
        s.clipRegions !== undefined ? `url(#${clipId(s.id)})` : undefined
      }
      fill={fillValue(s)}
      stroke={s.stroke}
      strokeWidth={s.strokeWidth}
      opacity={s.opacity}
      fillOpacity={a?.fillOpacity}
      strokeOpacity={a?.strokeOpacity}
      strokeLinecap={a?.cap}
      strokeLinejoin={a?.join}
      strokeDasharray={a?.dash?.join(" ")}
      style={
        a?.blend && a.blend !== "normal" ? { mixBlendMode: a.blend } : undefined
      }
      filter={
        hasEffect(s) && !s.alphaMasks?.length
          ? `url(#${effectId(s.id)})`
          : undefined
      }
    >
      <defs>
        {s.textPath && <path id={textPathId(s.id)} d={scaledTextPath(s)} />}

        {(s.alphaMasks ?? []).map((m, i) => {
          const g = alphaGradientId(s.id, i),
            id = alphaMaskId(s.id, i),
            pad = maskPadding(s);
          const fill = m.kind === "path" ? m.fill : undefined;
          const stops =
            fill && fill.kind !== "solid"
              ? [...fill.stops]
                  .sort((a, b) => a.offset - b.offset)
                  .map((st, j) => (
                    <stop
                      key={j}
                      offset={st.offset}
                      stopColor="#ffffff"
                      stopOpacity={st.opacity}
                    />
                  ))
              : null;
          return (
            <g key={id}>
              {m.kind === "path" && fill?.kind === "linear" && (
                <linearGradient
                  id={g}
                  gradientUnits="userSpaceOnUse"
                  gradientTransform={`scale(${m.width} ${m.height})`}
                  {...alphaGradientAttrs(m)}
                >
                  {stops}
                </linearGradient>
              )}
              {m.kind === "path" && fill?.kind === "radial" && (
                <radialGradient
                  id={g}
                  gradientUnits="userSpaceOnUse"
                  gradientTransform={`scale(${m.width} ${m.height})`}
                  {...alphaGradientAttrs(m)}
                >
                  {stops}
                </radialGradient>
              )}
              <mask
                id={id}
                maskUnits="userSpaceOnUse"
                maskContentUnits="userSpaceOnUse"
                style={{ maskType: "alpha" }}
                x={-pad}
                y={-pad}
                width={s.w + 2 * pad}
                height={s.h + 2 * pad}
              >
                <g
                  transform={`matrix(${localMaskMatrix(s, m).join(" ")})`}
                  opacity={m.opacity}
                  stroke="none"
                >
                  {m.kind === "image" ? (
                    <image
                      href={m.imageData}
                      width={m.width}
                      height={m.height}
                      preserveAspectRatio="none"
                    />
                  ) : (
                    <path
                      d={m.path}
                      fill={
                        m.fill.kind === "solid"
                          ? m.fill.color === "none"
                            ? "none"
                            : "#ffffff"
                          : `url(#${g})`
                      }
                      fillRule={m.evenOdd ? "evenodd" : "nonzero"}
                    />
                  )}
                </g>
              </mask>
            </g>
          );
        })}
        {s.clipRegions !== undefined && (
          <clipPath id={clipId(s.id)} clipPathUnits="userSpaceOnUse">
            <path d={clipData(s)} fillRule="evenodd" clipRule="evenodd" />
          </clipPath>
        )}
        {f.kind !== "solid" &&
          (f.kind === "linear" ? (
            <linearGradient id={gradientId(s.id)} {...gradientAttributes(f)}>
              {[...f.stops]
                .sort((a, b) => a.offset - b.offset)
                .map((v, i) => (
                  <stop
                    key={i}
                    offset={v.offset}
                    stopColor={v.color}
                    stopOpacity={v.opacity}
                  />
                ))}
            </linearGradient>
          ) : (
            <radialGradient id={gradientId(s.id)} {...gradientAttributes(f)}>
              {[...f.stops]
                .sort((a, b) => a.offset - b.offset)
                .map((v, i) => (
                  <stop
                    key={i}
                    offset={v.offset}
                    stopColor={v.color}
                    stopOpacity={v.opacity}
                  />
                ))}
            </radialGradient>
          ))}
        {hasEffect(s) && (
          <filter
            id={effectId(s.id)}
            filterUnits="userSpaceOnUse"
            x={-padding}
            y={-padding}
            width={s.w + padding * 2}
            height={s.h + padding * 2}
            colorInterpolationFilters="sRGB"
          >
            {a?.colorEffect && (
              <feColorMatrix
                type="matrix"
                values={colorEffects[a.colorEffect]}
              />
            )}
            {a?.blur ? <feGaussianBlur stdDeviation={a.blur / 2} /> : null}
            {shadow && (
              <feDropShadow
                dx={shadow.x}
                dy={shadow.y}
                stdDeviation={shadow.blur / 2}
                floodColor={shadow.color}
                floodOpacity={shadow.opacity}
              />
            )}
          </filter>
        )}
      </defs>
      {(s.alphaMasks ?? []).reduceRight<ReactNode>(
        (inner, _, i) => (
          <g mask={`url(#${alphaMaskId(s.id, i)})`}>{inner}</g>
        ),
        s.alphaMasks?.length && hasEffect(s) ? (
          <g filter={`url(#${effectId(s.id)})`}>{content}</g>
        ) : (
          content
        ),
      )}
    </g>
  );
});
