import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Empty,
  Form,
  Input,
  InputNumber,
  List,
  Modal,
  Pagination,
  Popconfirm,
  Segmented,
  Select,
  Skeleton,
  Space,
  Tag,
  Tooltip,
  message,
} from 'antd';
import {
  AimOutlined,
  AppstoreOutlined,
  DeleteOutlined,
  EditOutlined,
  EnvironmentOutlined,
  FileImageOutlined,
  PlusOutlined,
  ReloadOutlined,
  SaveOutlined,
  SearchOutlined,
  UndoOutlined,
} from '@ant-design/icons';
import axios from 'axios';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectAuth } from '@/redux/auth/selectors';
import { API_BASE_URL } from '@/config/serverApiConfig';
import useLanguage from '@/locale/useLanguage';
import { MonitorLayout } from '@/layout';
import { formatDateTime } from '@/utils/format';
import MapCanvas from './MapCanvas';
import { identity, inside, placementChanges, zoneFor } from './geometry.mjs';
import './style.css';

const api = async (method, path, data) =>
  (
    await axios.request({
      method,
      url: API_BASE_URL + 'factory-map/' + path,
      data,
      withCredentials: true,
      headers: { token: window.localStorage.getItem('token') },
    })
  ).data.result;
const errorText = (error) => error?.response?.data?.message || error.message;
const blankDraft = { zones: [], placements: [] };
const fromMap = (map) => ({ zones: map.zones || [], placements: map.placements || [] });
const PAGE_SIZE = 30;

export default function FactoryMapPage() {
  const t = useLanguage();
  const navigate = useNavigate();
  const { current } = useSelector(selectAuth);
  const canEdit = ['admin', 'staffAdmin', 'staff'].includes(current.role);
  const canCreate = canEdit || current.role === 'createOnly';
  const [params, setParams] = useSearchParams();
  const [catalog, setCatalog] = useState({ factories: [], parts: [] });
  const [factory, setFactory] = useState(params.get('factory') || '');
  const [mapId, setMapId] = useState(params.get('map') || '');
  const [maps, setMaps] = useState([]),
    [data, setData] = useState(null);
  const [draft, setDraft] = useState(blankDraft),
    [undo, setUndo] = useState([]);
  const [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0),
    [editing, setEditing] = useState(false),
    [drawing, setDrawing] = useState(false);
  const [part, setPart] = useState(''),
    [zoneId, setZoneId] = useState(''),
    [selected, setSelected] = useState('');
  const [focus, setFocus] = useState(null),
    [status, setStatus] = useState('all'),
    [pool, setPool] = useState('unplaced');
  const [search, setSearch] = useState(''),
    [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false),
    [createBusy, setCreateBusy] = useState(false);
  const [image, setImage] = useState(null),
    [zoneModal, setZoneModal] = useState(null),
    [members, setMembers] = useState(null);
  const [createForm] = Form.useForm(),
    [zoneForm] = Form.useForm();
  const [positionForm] = Form.useForm();
  const [positionDevice, setPositionDevice] = useState('');
  const [reference, setReference] = useState(null);
  const [conflict, setConflict] = useState(false),
    [catalogError, setCatalogError] = useState('');
  const dirty = useMemo(
    () => !!data && JSON.stringify(draft) !== JSON.stringify(fromMap(data.map)),
    [draft, data]
  );
  const changeCount = useMemo(
    () => (data ? placementChanges(data.map.placements || [], draft.placements).length : 0),
    [data, draft]
  );

  useEffect(() => {
    let active = true;
    setCatalogError('');
    api('get', 'catalog')
      .then((result) => {
        if (!active) return;
        setCatalog(result);
        setFactory((value) =>
          result.factories.some((f) => identity(f) === value)
            ? value
            : identity(result.factories[0])
        );
        if (!result.factories.length) setLoading(false);
      })
      .catch((e) => {
        if (active) {
          setCatalogError(errorText(e));
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [refresh]);
  useEffect(() => {
    if (!factory) return;
    let active = true;
    setLoading(true);
    setError('');
    setMaps([]);
    setData(null);
    api('get', 'list?factory=' + encodeURIComponent(factory))
      .then((result) => {
        if (!active) return;
        setMaps(result);
        setMapId((value) =>
          result.some((m) => identity(m) === value) ? value : identity(result[0])
        );
        if (!result.length) setLoading(false);
      })
      .catch((e) => {
        if (active) {
          setError(errorText(e));
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [factory, refresh]);
  useEffect(() => {
    if (!createOpen || reference) return undefined;
    let active = true;
    api('get', 'reference')
      .then((result) => {
        if (active) setReference(result);
      })
      .catch((e) => {
        if (active) message.error(errorText(e));
      });
    return () => {
      active = false;
    };
  }, [createOpen, reference]);
  useEffect(() => {
    if (!mapId || !maps.some((m) => identity(m) === mapId)) return;
    let active = true;
    setLoading(true);
    setError('');
    setConflict(false);
    setData(null);
    setEditing(false);
    setDrawing(false);
    setSelected('');
    setZoneId('');
    setPart('');
    setUndo([]);
    setFocus(null);
    api('get', 'read/' + mapId)
      .then((result) => {
        if (!active) return;
        setData(result);
        setDraft(fromMap(result.map));
        setLoading(false);
      })
      .catch((e) => {
        if (active) {
          setError(errorText(e));
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [mapId, maps]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    if (!dirty) return undefined;
    const guardNavigation = (event) => {
      const anchor = event.target.closest?.('a[href]');
      if (
        !anchor ||
        anchor.target === '_blank' ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const url = new URL(anchor.href, window.location.origin);
      if (url.origin !== window.location.origin || url.pathname === '/factory-map') return;
      event.preventDefault();
      event.stopPropagation();
      if (saving) {
        message.info(t('map_wait_save'));
        return;
      }
      Modal.confirm({
        title: t('map_unsaved_title'),
        content: t('map_unsaved_hint'),
        okText: t('map_discard'),
        onOk: () => navigate(url.pathname + url.search + url.hash),
      });
    };
    document.addEventListener('click', guardNavigation, true);
    return () => document.removeEventListener('click', guardNavigation, true);
  }, [dirty, navigate, t, saving]);
  useEffect(() => {
    setPage(1);
  }, [part, pool, search, status, mapId]);

  const devices = data?.devices || [];
  const byId = useMemo(() => new Map((data?.devices || []).map((d) => [d._id, d])), [data]);
  const placementById = useMemo(
    () => new Map(draft.placements.map((p) => [identity(p.device), p])),
    [draft]
  );
  const zoneById = useMemo(() => new Map(draft.zones.map((z) => [z.id, z])), [draft]);
  const partById = useMemo(() => new Map(catalog.parts.map((p) => [identity(p), p])), [catalog]);
  const validPoints = useMemo(
    () =>
      draft.placements.flatMap((p) => {
        const device = byId.get(identity(p.device)),
          zone = zoneById.get(p.zoneId);
        return device &&
          zone &&
          partById.has(device.part) &&
          identity(zone.part) === device.part &&
          inside(p, zone)
          ? [{ ...device, ...p, device: device._id }]
          : [];
      }),
    [draft, byId, zoneById, partById]
  );
  const validIds = useMemo(() => new Set(validPoints.map((p) => p.device)), [validPoints]);
  const stale = draft.placements.filter((p) => !validIds.has(identity(p.device)));
  const matchesStatus = (d) =>
    status === 'all' ||
    (status === 'online' && d.online) ||
    (status === 'offline' && !d.online) ||
    (status === 'violation' && d.violation);
  const visiblePoints = validPoints.filter((p) => (!part || p.part === part) && matchesStatus(p));
  const filteredDevices = devices.filter((d) => {
    if (part && d.part !== part) return false;
    if (!matchesStatus(d)) return false;
    if (
      ![d.hostname, d.username, d.ip, d.mac]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase().trim())
    )
      return false;
    const otherMap = d.location && d.location.mapId !== mapId;
    return (
      pool === 'all' ||
      (pool === 'placed' && validIds.has(d._id)) ||
      (pool === 'unplaced' && !validIds.has(d._id) && (!otherMap || d.location?.valid === false)) ||
      (pool === 'other' && otherMap)
    );
  });
  const selectedDevice = byId.get(selected),
    selectedPlacement = placementById.get(selected),
    selectedZone = zoneById.get(zoneId);
  const selectedElsewhere = selectedDevice?.location && selectedDevice.location.mapId !== mapId;
  const unplacedCount = devices.filter(
    (d) =>
      !validIds.has(d._id) &&
      (!d.location || d.location.valid === false || d.location.mapId === mapId)
  ).length;

  const changeDraft = (next) => {
    if (!canEdit || saving) return;
    setUndo((old) => [...old.slice(-29), draft]);
    setDraft(next);
  };
  const discard = () => {
    if (data) setDraft(fromMap(data.map));
    setUndo([]);
    setConflict(false);
    setDrawing(false);
    setSelected('');
    setZoneId('');
    setFocus({ reset: true, key: Date.now() });
  };
  const guarded = (action) => {
    if (saving) return;
    if (dirty)
      Modal.confirm({
        title: t('map_unsaved_title'),
        content: t('map_unsaved_hint'),
        okText: t('map_discard'),
        cancelText: t('cancel'),
        onOk: action,
      });
    else action();
  };
  const selectFactory = (value) =>
    guarded(() => {
      setFactory(value);
      setMapId('');
      setParams({ factory: value });
    });
  const selectMap = (value) =>
    guarded(() => {
      setMapId(value);
      setParams({ factory, map: value });
    });
  const selectZone = (zone) => {
    if (!zone) return;
    setZoneId(zone.id);
    setPart(identity(zone.part));
    setFocus({ zone, key: Date.now() });
  };
  const selectDevice = useCallback(
    (id, options = {}) => {
      const device = byId.get(id);
      if (!device) return;
      setSelected(id);
      setPart(device.part);
      setDrawing(false);
      const p = placementById.get(id);
      if (p && options.focus !== false && validIds.has(id)) {
        setZoneId(p.zoneId);
        setFocus({ point: p, key: Date.now() });
      } else if ((!p || !validIds.has(id)) && options.focus !== false) {
        const zone = draft.zones.find((z) => identity(z.part) === device.part);
        if (zone) {
          setZoneId(zone.id);
          setFocus({ zone, key: Date.now() });
        }
      }
    },
    [byId, placementById, validIds, draft.zones]
  );
  const place = (deviceId, point, preferredZone) => {
    if (!canEdit || !editing || saving) return;
    const device = byId.get(deviceId);
    if (!device) return;
    if (!device.part || !partById.has(device.part))
      return message.warning(t('map_device_needs_part'));
    if (device.location && device.location.mapId !== mapId)
      return message.warning(t('map_other_map_hint'));
    const zone = preferredZone
      ? zoneById.get(preferredZone)
      : zoneFor(point, draft.zones, device.part);
    if (!zone || identity(zone.part) !== device.part || !inside(point, zone))
      return message.warning(t('map_wrong_zone'));
    const placement = {
      device: deviceId,
      zoneId: zone.id,
      x: Number(point.x.toFixed(6)),
      y: Number(point.y.toFixed(6)),
    };
    // Avoid rounding a boundary point outside a very small area.
    placement.x = Math.max(zone.x, Math.min(zone.x + zone.width, placement.x));
    placement.y = Math.max(zone.y, Math.min(zone.y + zone.height, placement.y));
    changeDraft({
      ...draft,
      placements: [...draft.placements.filter((p) => identity(p.device) !== deviceId), placement],
    });
    setSelected(deviceId);
    setZoneId(zone.id);
    setPart(device.part);
  };
  const removePlacement = (id) =>
    changeDraft({
      ...draft,
      placements: draft.placements.filter((p) => identity(p.device) !== id),
    });
  const openPosition = () => {
    if (!selectedDevice || !editing || selectedElsewhere) return;
    const zone =
      draft.zones.find(
        (z) => z.id === selectedPlacement?.zoneId && identity(z.part) === selectedDevice.part
      ) || draft.zones.find((z) => identity(z.part) === selectedDevice.part);
    if (!zone) return message.warning(t('map_area_setup_hint'));
    positionForm.setFieldsValue({
      zoneId: zone.id,
      x:
        (selectedPlacement && inside(selectedPlacement, zone)
          ? selectedPlacement.x
          : zone.x + zone.width / 2) * 100,
      y:
        (selectedPlacement && inside(selectedPlacement, zone)
          ? selectedPlacement.y
          : zone.y + zone.height / 2) * 100,
    });
    setPositionDevice(selectedDevice._id);
  };
  const savePosition = async () => {
    try {
      const values = await positionForm.validateFields();
      const zone = zoneById.get(values.zoneId),
        point = { x: values.x / 100, y: values.y / 100 };
      if (!zone || !inside(point, zone)) return message.warning(t('map_wrong_zone'));
      place(positionDevice, point, zone.id);
      setPositionDevice('');
    } catch {
      /* Form fields display validation feedback. */
    }
  };
  const save = async () => {
    if (!data || !dirty || saving) return;
    setSaving(true);
    try {
      const result = await api('patch', 'save/' + mapId, {
        revision: data.map.revision,
        zones: draft.zones,
        changes: placementChanges(data.map.placements || [], draft.placements),
      });
      setData((previous) => ({
        ...previous,
        map: { ...previous.map, ...draft, ...result },
        devices: previous.devices.map((d) => {
          const p = placementById.get(d._id);
          return {
            ...d,
            location: p
              ? { mapId, mapName: data.map.name, factory, zoneId: p.zoneId }
              : d.location?.mapId === mapId
              ? null
              : d.location,
          };
        }),
      }));
      setUndo([]);
      setConflict(false);
      message.success(t('map_saved'));
    } catch (e) {
      if (e.response?.status === 409) setConflict(true);
      message.error(errorText(e));
    } finally {
      setSaving(false);
    }
  };
  const openZone = (rect, existing) => {
    setDrawing(false);
    setZoneModal(existing || { id: crypto.randomUUID() });
    zoneForm.setFieldsValue({
      name: existing?.name || '',
      part: identity(existing?.part) || part || undefined,
      color: existing?.color || '#1677ff',
      x: rect.x * 100,
      y: rect.y * 100,
      width: rect.width * 100,
      height: rect.height * 100,
    });
  };
  const saveZone = async () => {
    try {
      const values = await zoneForm.validateFields();
      const zone = {
        id: zoneModal.id,
        part: values.part,
        name: values.name.trim(),
        color: values.color,
        x: values.x / 100,
        y: values.y / 100,
        width: values.width / 100,
        height: values.height / 100,
      };
      if (zone.x + zone.width > 1.00000001 || zone.y + zone.height > 1.00000001)
        return message.error(t('map_area_bounds'));
      const existing = zoneById.get(zone.id);
      if (
        draft.placements.some(
          (p) =>
            p.zoneId === zone.id &&
            (!inside(p, zone) || (existing && identity(existing.part) !== zone.part))
        )
      )
        return message.error(t('map_area_has_devices'));
      changeDraft({ ...draft, zones: [...draft.zones.filter((z) => z.id !== zone.id), zone] });
      setZoneModal(null);
      selectZone(zone);
    } catch {
      /* Form displays validation feedback. */
    }
  };
  const create = async () => {
    try {
      const values = await createForm.validateFields();
      if (values.source === 'upload' && !image) return message.error(t('map_select_image'));
      setCreateBusy(true);
      const result = await api('post', 'create', {
        factory,
        name: values.name,
        floor: values.floor || '',
        background:
          values.source === 'upload' ? { kind: 'upload', dataUrl: image } : { kind: 'reference' },
      });
      setCreateOpen(false);
      setMapId(identity(result));
      setParams({ factory, map: identity(result) });
      setRefresh((v) => v + 1);
      message.success(t('map_created'));
    } catch (e) {
      if (e.response) message.error(errorText(e));
    } finally {
      setCreateBusy(false);
    }
  };
  const loadImage = (file) => {
    setImage(null);
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 4 * 1024 * 1024)
      return message.error(t('map_image_rules'));
    const reader = new FileReader();
    reader.onload = () => setImage(reader.result);
    reader.onerror = () => message.error(t('map_image_error'));
    reader.readAsDataURL(file);
  };
  const exportLocations = () => {
    const safe = (v) =>
      '"' +
      String(v ?? '')
        .replace(/^\s*[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const rows = [
      ['Device', 'User', 'Department', 'Area', 'x_percent', 'y_percent'],
      ...validPoints.map((p) => [
        p.hostname,
        p.username,
        partById.get(p.part)?.name,
        zoneById.get(p.zoneId)?.name,
        (p.x * 100).toFixed(3),
        (p.y * 100).toFixed(3),
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob(['\uFEFF' + rows.map((r) => r.map(safe).join(',')).join('\r\n')], {
        type: 'text/csv;charset=utf-8',
      })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'factory-map-locations.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <MonitorLayout>
      <div className="fm-page">
        <header className="fm-header">
          <div>
            <span className="fm-eyebrow">{t('map_asset_location')}</span>
            <h1>
              <EnvironmentOutlined /> {t('factory_map')}
            </h1>
            <p>{t('map_subtitle')}</p>
          </div>
          <Space wrap>
            <Tooltip title={t('map_refresh_hint')}>
              <Button
                icon={<ReloadOutlined />}
                loading={loading}
                onClick={() => guarded(() => setRefresh((v) => v + 1))}
              >
                {t('refresh')}
              </Button>
            </Tooltip>
            {canCreate && (
              <Button
                icon={<PlusOutlined />}
                disabled={!factory}
                onClick={() =>
                  guarded(() => {
                    createForm.resetFields();
                    setImage(null);
                    setCreateOpen(true);
                  })
                }
              >
                {t('map_new_plan')}
              </Button>
            )}
          </Space>
        </header>
        {catalogError && <Alert type="error" showIcon message={catalogError} />}
        <div className="fm-toolbar">
          <div className="fm-select-field">
            <small>{t('factory')}</small>
            <Select
              aria-label={t('factory')}
              placeholder={t('map_choose_factory')}
              value={factory || undefined}
              options={catalog.factories.map((f) => ({ value: identity(f), label: f.name }))}
              onChange={selectFactory}
              showSearch
              optionFilterProp="label"
            />
          </div>
          <span className="fm-breadcrumb">/</span>
          <div className="fm-select-field">
            <small>{t('map_floor_plan')}</small>
            <Select
              aria-label={t('map_floor_plan')}
              placeholder={t('map_choose_plan')}
              value={mapId || undefined}
              options={maps.map((m) => ({
                value: identity(m),
                label: [m.floor, m.name].filter(Boolean).join(' · '),
              }))}
              onChange={selectMap}
            />
          </div>
          <div className="fm-toolbar-actions">
            {data && canEdit && (
              <Button
                type={editing ? 'primary' : 'default'}
                icon={<EditOutlined />}
                onClick={() =>
                  editing
                    ? guarded(() => {
                        discard();
                        setEditing(false);
                      })
                    : setEditing(true)
                }
              >
                {t(editing ? 'map_finish_edit' : 'map_edit_layout')}
              </Button>
            )}
            {data && (
              <Button onClick={exportLocations} disabled={!validPoints.length}>
                CSV
              </Button>
            )}
          </div>
        </div>
        {error && <Alert type="error" showIcon message={error} />}
        {loading ? (
          <div className="fm-loading">
            <Skeleton active paragraph={{ rows: 12 }} />
          </div>
        ) : !data ? (
          <div className="fm-empty">
            <Empty
              image={<FileImageOutlined style={{ fontSize: 64 }} />}
              description={catalog.factories.length ? t('map_no_plan') : t('map_no_factories')}
            />
            {canCreate && factory && (
              <Button
                type="primary"
                onClick={() => {
                  createForm.resetFields();
                  setImage(null);
                  setCreateOpen(true);
                }}
              >
                {t('map_create_first')}
              </Button>
            )}
            <p>{t('map_reference_notice')}</p>
          </div>
        ) : (
          <>
            <div className="fm-stat-row">
              {[
                ['map_factory_devices', devices.length],
                ['map_on_this_plan', validPoints.length],
                ['map_needs_position', unplacedCount],
                ['map_online_devices', devices.filter((d) => d.online).length],
              ].map(([label, count]) => (
                <div key={label}>
                  <span>{t(label)}</span>
                  <strong>{count.toLocaleString()}</strong>
                </div>
              ))}
            </div>
            {dirty && (
              <Alert
                className="fm-draft-alert"
                type={conflict ? 'error' : 'warning'}
                showIcon
                message={t(conflict ? 'map_conflict' : 'map_unsaved_title')}
                description={
                  t('map_draft_hint') + ' · ' + changeCount + ' ' + t('map_device_changes')
                }
                action={
                  <Space wrap>
                    <Button
                      disabled={!undo.length || saving}
                      icon={<UndoOutlined />}
                      onClick={() => {
                        const previous = undo[undo.length - 1];
                        setDraft(previous);
                        setUndo((old) => old.slice(0, -1));
                      }}
                    >
                      {t('map_undo')}
                    </Button>
                    <Popconfirm title={t('map_unsaved_hint')} onConfirm={discard}>
                      <Button disabled={saving}>{t('map_discard')}</Button>
                    </Popconfirm>
                    <Button
                      type="primary"
                      loading={saving}
                      icon={<SaveOutlined />}
                      disabled={conflict}
                      onClick={save}
                    >
                      {t('save')}
                    </Button>
                    {conflict && (
                      <Button onClick={() => guarded(() => setRefresh((v) => v + 1))}>
                        {t('refresh')}
                      </Button>
                    )}
                  </Space>
                }
              />
            )}
            <div className="fm-layout">
              <aside className="fm-sidebar">
                <div className="fm-sidebar-top">
                  <h3>
                    <AppstoreOutlined /> {t('map_departments_devices')}
                  </h3>
                  <Select
                    aria-label={t('part')}
                    showSearch
                    optionFilterProp="label"
                    value={part}
                    onChange={(value) => {
                      setPart(value);
                      setZoneId('');
                      setSelected('');
                      if (!value) setFocus({ reset: true, key: Date.now() });
                      const zone = draft.zones.find((z) => identity(z.part) === value);
                      if (zone) setFocus({ zone, key: Date.now() });
                    }}
                    options={[
                      { value: '', label: t('map_all_departments') },
                      ...catalog.parts.map((p) => ({
                        value: identity(p),
                        label:
                          p.name +
                          ' (' +
                          devices.filter((d) => d.part === identity(p)).length +
                          ')',
                      })),
                    ]}
                  />
                  <Select
                    aria-label={t('map_area')}
                    value={zoneById.has(zoneId) ? zoneId : undefined}
                    allowClear
                    placeholder={t('map_choose_area')}
                    onChange={(value) => {
                      if (!value) setZoneId('');
                      else selectZone(zoneById.get(value));
                    }}
                    options={draft.zones
                      .filter((z) => !part || identity(z.part) === part)
                      .map((z) => ({ value: z.id, label: z.name }))}
                  />
                  {editing && (
                    <Space wrap>
                      <Button
                        type={drawing ? 'primary' : 'default'}
                        icon={<PlusOutlined />}
                        onClick={() => {
                          setDrawing(!drawing);
                          setSelected('');
                        }}
                      >
                        {t('map_draw_area')}
                      </Button>
                      <Button
                        onClick={() => openZone({ x: 0.1, y: 0.1, width: 0.25, height: 0.2 })}
                      >
                        {t('map_add_coordinates')}
                      </Button>
                    </Space>
                  )}
                  {selectedZone && (
                    <div className="fm-area-card">
                      <span style={{ borderColor: selectedZone.color }}>{selectedZone.name}</span>
                      <small>
                        {partById.get(identity(selectedZone.part))?.name ||
                          t('map_missing_department')}
                      </small>
                      {editing && (
                        <Space>
                          <Button
                            size="small"
                            icon={<EditOutlined />}
                            onClick={() => openZone(selectedZone, selectedZone)}
                          >
                            {t('edit')}
                          </Button>
                          <Popconfirm
                            title={t('map_delete_area_title')}
                            description={t('map_delete_area_hint')}
                            onConfirm={() => {
                              changeDraft({
                                zones: draft.zones.filter((z) => z.id !== zoneId),
                                placements: draft.placements.filter((p) => p.zoneId !== zoneId),
                              });
                              setZoneId('');
                            }}
                          >
                            <Button size="small" danger icon={<DeleteOutlined />} />
                          </Popconfirm>
                        </Space>
                      )}
                    </div>
                  )}
                  <Input
                    allowClear
                    prefix={<SearchOutlined />}
                    placeholder={t('map_search_device')}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  <Segmented
                    block
                    size="small"
                    value={pool}
                    onChange={setPool}
                    options={['unplaced', 'placed', 'other', 'all'].map((value) => ({
                      value,
                      label: t('map_pool_' + value),
                    }))}
                  />
                  <small>
                    {filteredDevices.length} {t('map_matching_devices')}
                  </small>
                </div>
                <div className="fm-device-pool">
                  <List
                    dataSource={filteredDevices.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
                    locale={{ emptyText: t('map_no_matching_devices') }}
                    renderItem={(device) => {
                      const other = device.location && device.location.mapId !== mapId;
                      return (
                        <List.Item className={selected === device._id ? 'is-selected' : ''}>
                          <div
                            className="fm-device-row"
                            draggable={editing && !other && !saving}
                            onDragStart={(e) => {
                              e.dataTransfer.setData('application/x-device-id', device._id);
                              e.dataTransfer.effectAllowed = 'move';
                              selectDevice(device._id);
                            }}
                          >
                            <button type="button" onClick={() => selectDevice(device._id)}>
                              <strong>
                                <Badge status={device.online ? 'success' : 'default'} />
                                {device.hostname || device._id.slice(-7)}
                              </strong>
                              <small>
                                {device.username || '—'} · {device.ip || '—'}
                              </small>
                            </button>
                            <span>
                              {other ? (
                                <Tag>{device.location.mapName}</Tag>
                              ) : validIds.has(device._id) ? (
                                <EnvironmentOutlined />
                              ) : (
                                <span className="fm-pool-hint">
                                  {t(editing ? 'map_drag_or_click' : 'map_unplaced')}
                                </span>
                              )}
                            </span>
                          </div>
                        </List.Item>
                      );
                    }}
                  />
                </div>
                <Pagination
                  simple
                  size="small"
                  current={page}
                  total={filteredDevices.length}
                  pageSize={PAGE_SIZE}
                  onChange={setPage}
                  hideOnSinglePage
                />
                {stale.length > 0 && (
                  <Alert
                    type="warning"
                    message={stale.length + ' ' + t('map_stale_positions')}
                    action={
                      editing ? (
                        <Popconfirm
                          title={t('map_clear_stale_hint')}
                          onConfirm={() =>
                            changeDraft({
                              ...draft,
                              placements: draft.placements.filter((p) =>
                                validIds.has(identity(p.device))
                              ),
                            })
                          }
                        >
                          <Button size="small">{t('map_clear_stale')}</Button>
                        </Popconfirm>
                      ) : null
                    }
                  />
                )}
              </aside>
              <section className="fm-stage">
                <div className="fm-stage-bar">
                  <div>
                    <Tag color={editing ? 'orange' : 'blue'}>
                      {t(editing ? 'map_editing' : 'map_browsing')}
                    </Tag>
                    <strong>{part ? partById.get(part)?.name : t('map_factory_overview')}</strong>
                  </div>
                  <Select
                    aria-label={t('status')}
                    value={status}
                    onChange={setStatus}
                    options={['all', 'online', 'offline', 'violation'].map((value) => ({
                      value,
                      label: t('map_status_' + value),
                    }))}
                  />
                </div>
                {!draft.zones.length && (
                  <Alert
                    showIcon
                    type="info"
                    message={t('map_no_areas')}
                    description={t(canEdit ? 'map_area_setup_hint' : 'map_readonly_setup_hint')}
                  />
                )}
                <MapCanvas
                  key={mapId}
                  background={data.map.background}
                  zones={draft.zones}
                  points={visiblePoints}
                  selectedPart={part}
                  selectedDevice={selected}
                  selectedZone={zoneId}
                  editing={editing && !saving}
                  drawing={drawing && editing && !saving}
                  placing={selectedElsewhere ? '' : selected}
                  focus={focus}
                  t={t}
                  onPlace={place}
                  onSelect={selectDevice}
                  onZone={selectZone}
                  onDraw={(rect) => openZone(rect)}
                  onCluster={setMembers}
                />
                <div className="fm-legend">
                  <span>
                    <i className="fm-dot fm-dot--online" />
                    {t('online')}
                  </span>
                  <span>
                    <i className="fm-dot fm-dot--offline" />
                    {t('offline')}
                  </span>
                  <span>
                    <i className="fm-dot fm-dot--danger" />
                    {t('map_status_violation')}
                  </span>
                  <span>
                    {visiblePoints.length} {t('map_visible_positions')} · {t('map_cluster_hint')}
                  </span>
                </div>
                {selectedDevice && (
                  <div className="fm-inspector">
                    <div>
                      <h3>{selectedDevice.hostname || selectedDevice._id}</h3>
                      <p>
                        {selectedDevice.username || '—'} · {selectedDevice.ip || '—'}
                      </p>
                      <small>
                        {partById.get(selectedDevice.part)?.name || t('map_missing_department')}
                        {selectedPlacement
                          ? ' / ' + (zoneById.get(selectedPlacement.zoneId)?.name || '—')
                          : ''}
                      </small>
                      {selectedElsewhere && (
                        <Alert
                          type="info"
                          message={selectedDevice.location.mapName}
                          description={t('map_other_map_hint')}
                        />
                      )}
                    </div>
                    <Space wrap>
                      {current.role !== 'tracker' && (
                        <>
                          <Link to={'/device/monitor/' + selectedDevice._id}>{t('monitor')}</Link>
                          <Link to={'/device/history/' + selectedDevice._id}>{t('history')}</Link>
                        </>
                      )}
                      {selectedElsewhere && (
                        <Button
                          size="small"
                          onClick={() =>
                            guarded(() => {
                              const location = selectedDevice.location;
                              setFactory(location.factory);
                              setMapId(location.mapId);
                              setParams({ factory: location.factory, map: location.mapId });
                            })
                          }
                        >
                          {t('map_open_other_plan')}
                        </Button>
                      )}
                      {editing && !selectedElsewhere && (
                        <Button size="small" icon={<AimOutlined />} onClick={openPosition}>
                          {t('map_add_coordinates')}
                        </Button>
                      )}
                      {editing && selectedPlacement && (
                        <Button
                          size="small"
                          danger
                          onClick={() => removePlacement(selectedDevice._id)}
                        >
                          {t('map_unplace')}
                        </Button>
                      )}
                    </Space>
                  </div>
                )}
              </section>
            </div>
            <p className="fm-footnote">
              {t('map_manual_notice')} · {t('map_status_as_of')}: {formatDateTime(data.serverTime)}
            </p>
          </>
        )}
        <Modal
          title={t('map_new_plan')}
          open={createOpen}
          onCancel={() => !createBusy && setCreateOpen(false)}
          onOk={create}
          confirmLoading={createBusy}
          destroyOnClose
        >
          <Form form={createForm} layout="vertical" initialValues={{ source: 'reference' }}>
            <Form.Item
              name="name"
              label={t('name')}
              rules={[{ required: true, whitespace: true, max: 120 }]}
            >
              <Input placeholder={t('map_plan_name_example')} />
            </Form.Item>
            <Form.Item name="floor" label={t('map_floor')} rules={[{ max: 80 }]}>
              <Input placeholder={t('map_floor_example')} />
            </Form.Item>
            <Form.Item name="source" label={t('map_background')}>
              <Select
                options={[
                  { value: 'reference', label: t('map_reference_plan') },
                  { value: 'upload', label: t('map_upload_plan') },
                ]}
              />
            </Form.Item>
            <Form.Item noStyle shouldUpdate={(a, b) => a.source !== b.source}>
              {({ getFieldValue }) =>
                getFieldValue('source') === 'upload' ? (
                  <div>
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      aria-label={t('map_upload_plan')}
                      onChange={(e) => loadImage(e.target.files?.[0])}
                    />
                    <p className="fm-muted">{t('map_image_rules')}</p>
                    {image && (
                      <img className="fm-upload-preview" src={image} alt={t('map_background')} />
                    )}
                  </div>
                ) : (
                  <div>
                    <Alert type="info" message={t('map_reference_notice')} />
                    {reference && (
                      <img
                        className="fm-upload-preview"
                        src={reference.dataUrl}
                        alt={t('map_reference_plan')}
                      />
                    )}
                  </div>
                )
              }
            </Form.Item>
          </Form>
        </Modal>
        <Modal
          title={t('map_position')}
          open={!!positionDevice}
          onCancel={() => setPositionDevice('')}
          onOk={savePosition}
          destroyOnClose
        >
          <Form form={positionForm} layout="vertical">
            <Form.Item name="zoneId" label={t('map_area')} rules={[{ required: true }]}>
              <Select
                options={draft.zones
                  .filter((z) => identity(z.part) === byId.get(positionDevice)?.part)
                  .map((z) => ({ value: z.id, label: z.name }))}
                onChange={(value) => {
                  const zone = zoneById.get(value);
                  if (zone)
                    positionForm.setFieldsValue({
                      x: (zone.x + zone.width / 2) * 100,
                      y: (zone.y + zone.height / 2) * 100,
                    });
                }}
              />
            </Form.Item>
            <Space>
              {['x', 'y'].map((field) => (
                <Form.Item
                  key={field}
                  name={field}
                  label={t('map_' + field) + ' (%)'}
                  rules={[{ required: true }]}
                >
                  <InputNumber min={0} max={100} step={0.1} />
                </Form.Item>
              ))}
            </Space>
            <Alert type="info" message={t('map_area_coordinates_hint')} />
          </Form>
        </Modal>
        <Modal
          title={t('map_area')}
          open={!!zoneModal}
          onCancel={() => setZoneModal(null)}
          onOk={saveZone}
          destroyOnClose
        >
          <Form form={zoneForm} layout="vertical">
            <Form.Item
              name="name"
              label={t('name')}
              rules={[{ required: true, whitespace: true, max: 100 }]}
            >
              <Input />
            </Form.Item>
            <Form.Item name="part" label={t('part')} rules={[{ required: true }]}>
              <Select
                showSearch
                optionFilterProp="label"
                options={catalog.parts.map((p) => ({ value: identity(p), label: p.name }))}
                onChange={(value) => {
                  if (!zoneForm.getFieldValue('name'))
                    zoneForm.setFieldValue('name', partById.get(value)?.name);
                }}
              />
            </Form.Item>
            <Form.Item name="color" label={t('map_color')}>
              <Select
                options={['#1677ff', '#13a8a8', '#722ed1', '#eb2f96', '#d48806', '#389e0d'].map(
                  (value) => ({ value, label: <span style={{ color: value }}>● {value}</span> })
                )}
              />
            </Form.Item>
            <div className="fm-coordinate-fields">
              {['x', 'y', 'width', 'height'].map((field) => (
                <Form.Item
                  key={field}
                  name={field}
                  label={t('map_' + field) + ' (%)'}
                  rules={[{ required: true }]}
                >
                  <InputNumber
                    min={field === 'width' || field === 'height' ? 0.5 : 0}
                    max={100}
                    step={0.5}
                  />
                </Form.Item>
              ))}
            </div>
            <Alert type="info" message={t('map_area_coordinates_hint')} />
          </Form>
        </Modal>
        <Modal
          title={t('map_cluster_devices')}
          open={!!members}
          onCancel={() => setMembers(null)}
          footer={null}
        >
          <List
            pagination={{ pageSize: 10 }}
            dataSource={(members || []).map((id) => byId.get(id)).filter(Boolean)}
            renderItem={(device) => (
              <List.Item>
                <Button
                  type="link"
                  onClick={() => {
                    selectDevice(device._id);
                    setMembers(null);
                  }}
                >
                  {device.hostname || device._id}
                </Button>
                <small>{device.username}</small>
              </List.Item>
            )}
          />
        </Modal>
      </div>
    </MonitorLayout>
  );
}
