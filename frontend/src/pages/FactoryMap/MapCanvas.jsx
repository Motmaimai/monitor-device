import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Space, Tooltip } from 'antd';
import {
  AimOutlined,
  MinusOutlined,
  PlusOutlined,
  UpOutlined,
  DownOutlined,
  LeftOutlined,
  RightOutlined,
} from '@ant-design/icons';
import { clusterPoints, constrainView, fitZone, rectangleBetween, zoomView } from './geometry.mjs';

export default function MapCanvas({
  background,
  zones,
  points,
  selectedPart,
  selectedDevice,
  selectedZone,
  editing,
  drawing,
  placing,
  focus,
  t,
  onPlace,
  onSelect,
  onZone,
  onDraw,
  onCluster,
}) {
  const svg = useRef(null),
    drag = useRef(null),
    host = useRef(null);
  const suppressClick = useRef(false);
  const height = (1000 * background.height) / background.width;
  const [view, setView] = useState({ x: 0, y: 0, width: 1000, height });
  const [size, setSize] = useState({ width: 900, height: 620 });
  const [ghost, setGhost] = useState(null),
    [rectangle, setRectangle] = useState(null),
    [anchor, setAnchor] = useState(null);
  const scale = Math.max(0.01, Math.min(size.width / view.width, size.height / view.height));
  const zoom = 1000 / view.width;
  const detail = !!selectedPart || zoom >= 2 || editing;
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    );
    if (host.current) observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!focus) return;
    if (focus.reset) setView({ x: 0, y: 0, width: 1000, height });
    else if (focus.zone) setView(fitZone(focus.zone, height));
    else if (focus.point)
      setView(
        constrainView(
          { x: focus.point.x * 1000 - 125, y: focus.point.y * height - height / 8, width: 250 },
          height
        )
      );
  }, [focus, height]);
  useEffect(() => {
    const element = svg.current;
    if (!element) return undefined;
    const wheel = (event) => {
      event.preventDefault();
      if (drag.current) return;
      const matrix = element.getScreenCTM()?.inverse();
      if (!matrix) return;
      const point = element.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      const anchor = point.matrixTransform(matrix);
      setView((v) => zoomView(v, event.deltaY < 0 ? 1.15 : 1 / 1.15, height, anchor));
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [height]);
  useEffect(() => {
    setAnchor(null);
    setRectangle(null);
  }, [drawing]);
  const clusters = useMemo(
    () => clusterPoints(points, view, height, scale, 44, selectedDevice),
    [points, view, height, scale, selectedDevice]
  );
  const byId = useMemo(() => new Map(points.map((p) => [p.device, p])), [points]);
  const counts = useMemo(() => {
    const result = new Map();
    for (const p of points) result.set(p.zoneId, (result.get(p.zoneId) || 0) + 1);
    return result;
  }, [points]);
  const coords = (event, matrix = svg.current?.getScreenCTM()?.inverse()) => {
    if (!matrix) return null;
    const p = svg.current.createSVGPoint();
    p.x = event.clientX;
    p.y = event.clientY;
    const world = p.matrixTransform(matrix);
    return { x: world.x / 1000, y: world.y / height, worldX: world.x, worldY: world.y };
  };
  const pan = (dx, dy) =>
    setView((v) => constrainView({ ...v, x: v.x + v.width * dx, y: v.y + v.height * dy }, height));
  const zoomBy = (factor) => setView((v) => zoomView(v, factor, height));
  const pointerDown = (e) => {
    if (e.button !== 0) return;
    suppressClick.current = false;
    const p = coords(e);
    if (!p) return;
    const device = e.target.closest('[data-device]')?.dataset.device;
    if (device && !editing) return;
    if (e.target.closest('[data-cluster]')) return;
    const zone = e.target.closest('[data-zone]')?.dataset.zone;
    drag.current = {
      type: device ? 'device' : drawing ? 'draw' : 'pan',
      device,
      zone,
      start: drawing && anchor ? anchor : p,
      view,
      matrix: svg.current.getScreenCTM().inverse(),
      moved: false,
    };
    svg.current.setPointerCapture(e.pointerId);
    if (device) {
      onSelect(device, { focus: false });
      setGhost({ ...p, device });
    }
  };
  const pointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const p = coords(e, d.matrix);
    if (!p) return;
    const dx = (p.x - d.start.x) * 1000,
      dy = (p.y - d.start.y) * height;
    d.moved ||= Math.hypot(dx * scale, dy * scale) > 4;
    if (d.type === 'device') setGhost({ ...p, device: d.device });
    else if (d.type === 'draw') setRectangle(rectangleBetween(d.start, p));
    else if (d.moved)
      setView(constrainView({ ...d.view, x: d.view.x - dx, y: d.view.y - dy }, height));
  };
  const pointerUp = (e) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    suppressClick.current = d.moved;
    const p = coords(e, d.matrix);
    setGhost(null);
    if (!p) return;
    if (d.type === 'device') {
      if (d.moved) onPlace(d.device, p);
    } else if (d.type === 'draw') {
      const rect = rectangleBetween(d.start, p);
      if (rect.width >= 0.005 && rect.height >= 0.005) {
        onDraw(rect);
        setAnchor(null);
      } else setAnchor(p);
      setRectangle(null);
    } else if (!d.moved) {
      if (editing && placing) onPlace(placing, p);
      else if (d.zone) onZone(zones.find((z) => z.id === d.zone));
    }
  };
  const activate = (cluster) => {
    if (cluster.count === 1) onSelect(cluster.devices[0]);
    else if (zoom < 15.9)
      setView((v) => zoomView(v, 2, height, { x: cluster.x * 1000, y: cluster.y * height }));
    else onCluster(cluster.devices);
  };
  const reset = () => setView({ x: 0, y: 0, width: 1000, height });
  return (
    <div
      className={
        'fm-canvas' + (drawing ? ' is-drawing' : '') + (placing && editing ? ' is-placing' : '')
      }
      ref={host}
    >
      <svg
        ref={svg}
        viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
        tabIndex={0}
        aria-label={t('map_canvas_label')}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={() => {
          drag.current = null;
          setGhost(null);
          setRectangle(null);
        }}
        onDragOver={(e) => {
          if (editing) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          const p = coords(e);
          if (editing && p) onPlace(e.dataTransfer.getData('application/x-device-id'), p);
        }}
        onKeyDown={(e) => {
          const actions = {
            ArrowLeft: () => pan(-0.15, 0),
            ArrowRight: () => pan(0.15, 0),
            ArrowUp: () => pan(0, -0.15),
            ArrowDown: () => pan(0, 0.15),
            '+': () => zoomBy(1.5),
            '=': () => zoomBy(1.5),
            '-': () => zoomBy(1 / 1.5),
            Home: reset,
          };
          if (actions[e.key]) {
            e.preventDefault();
            actions[e.key]();
          }
        }}
      >
        <image
          href={background.dataUrl}
          x="0"
          y="0"
          width="1000"
          height={height}
          draggable="false"
        />
        {zones.map((zone) => {
          const active =
            zone.id === selectedZone || (!!selectedPart && String(zone.part) === selectedPart);
          return (
            <g
              key={zone.id}
              data-zone={zone.id}
              role="button"
              tabIndex={0}
              aria-label={`${zone.name}: ${counts.get(zone.id) || 0}`}
              onKeyDown={(e) => {
                if (['Enter', ' '].includes(e.key)) {
                  e.preventDefault();
                  onZone(zone);
                }
              }}
            >
              <rect
                x={zone.x * 1000}
                y={zone.y * height}
                width={zone.width * 1000}
                height={zone.height * height}
                fill={zone.color}
                fillOpacity={active ? 0.2 : 0.08}
                stroke={zone.color}
                strokeWidth={active ? 3 : 1.5}
                vectorEffect="non-scaling-stroke"
              />
              {!detail && (
                <g
                  transform={`translate(${(zone.x + zone.width / 2) * 1000},${
                    (zone.y + zone.height / 2) * height
                  })`}
                >
                  <rect
                    x={-64 / scale}
                    y={-24 / scale}
                    width={128 / scale}
                    height={48 / scale}
                    rx={8 / scale}
                    className="fm-area-label"
                  />
                  <text
                    y={-4 / scale}
                    textAnchor="middle"
                    fontSize={11 / scale}
                    className="fm-area-text"
                  >
                    {zone.name.length > 20 ? zone.name.slice(0, 18) + '…' : zone.name}
                  </text>
                  <text
                    y={15 / scale}
                    textAnchor="middle"
                    fontSize={17 / scale}
                    fontWeight="700"
                    className="fm-area-text"
                  >
                    {counts.get(zone.id) || 0}
                  </text>
                </g>
              )}
            </g>
          );
        })}
        {detail &&
          clusters.map((cluster) => {
            const device = cluster.count === 1 ? byId.get(cluster.devices[0]) : null;
            const selected = device?.device === selectedDevice;
            const color = cluster.violations ? 'danger' : cluster.online ? 'online' : 'offline';
            return (
              <g
                key={cluster.key}
                data-cluster={cluster.count > 1 ? cluster.key : undefined}
                data-device={device?.device}
                transform={`translate(${cluster.x * 1000},${cluster.y * height})`}
                className={`fm-point fm-point--${color}${selected ? ' is-selected' : ''}`}
                role="button"
                tabIndex={0}
                aria-label={
                  device
                    ? `${device.hostname}: ${device.online ? t('online') : t('offline')}`
                    : `${cluster.count} ${t('map_devices')}`
                }
                onClick={(e) => {
                  e.stopPropagation();
                  if (suppressClick.current) {
                    suppressClick.current = false;
                    return;
                  }
                  activate(cluster);
                }}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (['Enter', ' '].includes(e.key)) {
                    e.preventDefault();
                    activate(cluster);
                  }
                  if (
                    editing &&
                    device &&
                    ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
                  ) {
                    e.preventDefault();
                    onPlace(device.device, {
                      x:
                        device.x +
                        (e.key === 'ArrowRight' ? 0.002 : e.key === 'ArrowLeft' ? -0.002 : 0),
                      y:
                        device.y +
                        (e.key === 'ArrowDown' ? 0.002 : e.key === 'ArrowUp' ? -0.002 : 0),
                    });
                  }
                }}
              >
                <title>
                  {device
                    ? [device.hostname, device.username, device.ip].filter(Boolean).join(' · ')
                    : `${cluster.count} ${t('map_devices')} · ${cluster.online} ${t('online')}`}
                </title>
                <circle
                  r={(cluster.count > 1 ? 18 : selected ? 11 : 8) / scale}
                  strokeWidth={selected ? 3 : 2}
                  vectorEffect="non-scaling-stroke"
                />
                {cluster.count > 1 && (
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={12 / scale}
                    fontWeight="700"
                  >
                    {cluster.count}
                  </text>
                )}
                {device && (selected || (zoom > 4 && clusters.length < 60)) && (
                  <text
                    className="fm-device-label"
                    x={13 / scale}
                    y={4 / scale}
                    fontSize={11 / scale}
                  >
                    {device.hostname || device.device.slice(-6)}
                  </text>
                )}
              </g>
            );
          })}
        {ghost && (
          <circle
            cx={ghost.x * 1000}
            cy={ghost.y * height}
            r={12 / scale}
            className="fm-drag-ghost"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {rectangle && (
          <rect
            x={rectangle.x * 1000}
            y={rectangle.y * height}
            width={rectangle.width * 1000}
            height={rectangle.height * height}
            className="fm-draw-rect"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {anchor && (
          <circle
            cx={anchor.x * 1000}
            cy={anchor.y * height}
            r={5 / scale}
            className="fm-drag-ghost"
          />
        )}
      </svg>
      <div className="fm-canvas-controls">
        <Space.Compact direction="vertical">
          <Tooltip title={t('map_zoom_in')}>
            <Button
              aria-label={t('map_zoom_in')}
              icon={<PlusOutlined />}
              onClick={() => zoomBy(1.5)}
            />
          </Tooltip>
          <Tooltip title={t('map_zoom_out')}>
            <Button
              aria-label={t('map_zoom_out')}
              icon={<MinusOutlined />}
              onClick={() => zoomBy(1 / 1.5)}
            />
          </Tooltip>
          <Tooltip title={t('map_fit')}>
            <Button aria-label={t('map_fit')} icon={<AimOutlined />} onClick={reset} />
          </Tooltip>
        </Space.Compact>
        <div className="fm-pan-controls">
          <Button
            size="small"
            aria-label={t('map_pan_up')}
            icon={<UpOutlined />}
            onClick={() => pan(0, -0.15)}
          />
          <div>
            <Button
              size="small"
              aria-label={t('map_pan_left')}
              icon={<LeftOutlined />}
              onClick={() => pan(-0.15, 0)}
            />
            <Button
              size="small"
              aria-label={t('map_pan_right')}
              icon={<RightOutlined />}
              onClick={() => pan(0.15, 0)}
            />
          </div>
          <Button
            size="small"
            aria-label={t('map_pan_down')}
            icon={<DownOutlined />}
            onClick={() => pan(0, 0.15)}
          />
        </div>
      </div>
      <div className="fm-canvas-level">
        {Math.round(zoom * 100)}% · {detail ? t('map_detail_level') : t('map_overview_level')}
      </div>
      <div className="fm-canvas-hint">
        {drawing
          ? t(anchor ? 'map_second_corner' : 'map_draw_hint')
          : editing && placing
          ? t('map_place_hint')
          : t('map_browse_hint')}
      </div>
    </div>
  );
}
