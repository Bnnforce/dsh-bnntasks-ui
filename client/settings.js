/**
 * 任务中心管理面板（客户端）
 *
 * 在 DSH 设置页新增一页「任务中心」。
 *
 * ⚠️ id 必须**精确等于包名** dsh-bnntasks-ui —— 模块表按包名索引。
 */
window.__ModuleLoader__.load({
  id: 'dsh-bnntasks-ui',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const API = '/bnntasks/config';
    const HANDSHAKE = '/bnntasks/handshake';
    const TOKEN_GLOBAL = '__DSH_BNNTASKS_TOKEN__';

    let handshaken = '';

    function injectedToken() {
      try {
        const v = window[TOKEN_GLOBAL];
        return typeof v === 'string' && v ? v : '';
      } catch { return ''; }
    }

    async function ensureToken(force) {
      if (!force && handshaken) return handshaken;
      const inj = injectedToken();
      if (inj && !force) { handshaken = inj; return inj; }
      const r = await fetch(HANDSHAKE, { headers: { 'sec-fetch-site': 'same-origin' } });
      if (!r.ok) throw new Error('握手失败 HTTP ' + r.status);
      const j = await r.json();
      if (!j || !j.token) throw new Error('握手未返回令牌');
      handshaken = j.token;
      return handshaken;
    }

    async function apiGet() {
      let t = await ensureToken(false);
      let r = await fetch(API, { headers: { 'x-bnntasks-token': t } });
      if (r.status === 403) {
        t = await ensureToken(true);
        r = await fetch(API, { headers: { 'x-bnntasks-token': t } });
      }
      if (!r.ok) throw new Error('读配置失败 HTTP ' + r.status);
      return r.json();
    }

    async function apiPost(patch) {
      let t = await ensureToken(false);
      let r = await fetch(API, {
        method: 'POST',
        headers: { 'x-bnntasks-token': t, 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (r.status === 403) {
        t = await ensureToken(true);
        r = await fetch(API, {
          method: 'POST',
          headers: { 'x-bnntasks-token': t, 'content-type': 'application/json' },
          body: JSON.stringify(patch),
        });
      }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((j && j.error) || ('保存失败 HTTP ' + r.status));
      return j;
    }

    const S = {
      wrap: { padding: '4px 2px 24px', fontSize: 13, lineHeight: 1.6 },
      card: { border: '1px solid #8883', borderRadius: 8, padding: '10px 12px', marginBottom: 12 },
      h2: { fontSize: 14, fontWeight: 600, margin: '0 0 8px' },
      row: { display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', borderBottom: '1px solid #8881' },
      name: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      tag: { fontSize: 11, padding: '1px 6px', borderRadius: 4, background: '#8882', flexShrink: 0 },
      btn: { padding: '6px 14px', borderRadius: 6, border: '1px solid #8886', background: 'transparent', color: 'inherit', cursor: 'pointer', fontSize: 13 },
      warn: { color: '#d97706', fontSize: 12, margin: '6px 0' },
      err: { color: '#dc2626', fontSize: 12, margin: '6px 0' },
      ok: { color: '#16a34a', fontSize: 12, margin: '6px 0' },
      note: { fontSize: 11, opacity: 0.65, marginTop: 2 },
    };

    function fmtEvery(ms) {
      if (!ms) return '';
      if (ms < 60000) return Math.round(ms / 1000) + ' 秒';
      if (ms < 3600000) return Math.round(ms / 60000) + ' 分钟';
      if (ms < 86400000) return Math.round(ms / 3600000) + ' 小时';
      return Math.round(ms / 86400000) + ' 天';
    }

    function Section() {
      const [state, setState] = React.useState({ loading: true, error: '', data: null });
      const [draft, setDraft] = React.useState(null);
      const [saving, setSaving] = React.useState(false);
      const [notice, setNotice] = React.useState(null);

      const load = React.useCallback(async () => {
        setState((s) => ({ ...s, loading: true, error: '' }));
        try {
          const j = await apiGet();
          setState({ loading: false, error: '', data: j });
          setDraft({
            masterEnabled: j.masterEnabled,
            disabledOwners: Array.isArray(j.disabledOwners) ? [...j.disabledOwners] : [],
            tasks: Object.fromEntries((j.tasks || []).map((t) => [t.id, t.enabled])),
          });
        } catch (e) {
          setState({ loading: false, error: e instanceof Error ? e.message : String(e), data: null });
        }
      }, []);

      React.useEffect(() => { load(); }, [load]);

      if (state.loading) return h('div', { style: S.wrap }, '读取中…');
      if (state.error) {
        return h('div', { style: S.wrap },
          h('div', { style: S.err }, '读不到配置：' + state.error),
          h('button', { type: 'button', style: S.btn, onClick: load }, '重试'));
      }

      const d = state.data || {};
      const tasks = d.tasks || [];
      const master = draft ? draft.masterEnabled : d.masterEnabled;
      const owners = draft ? draft.disabledOwners : (d.disabledOwners || []);

      const extCount = tasks.filter((t) => t.owner === 'ext').length;
      const pluginCount = tasks.filter((t) => t.owner === 'plugin').length;
      const onCount = tasks.filter((t) => draft && draft.tasks ? draft.tasks[t.id] : t.enabled).length;

      async function save() {
        setSaving(true);
        setNotice(null);
        try {
          await apiPost({
            masterEnabled: draft.masterEnabled,
            disabledOwners: draft.disabledOwners,
            tasks: draft.tasks,
          });
          setNotice({ ok: true, text: '已保存，调度器 1 秒内生效（不用重启）' });
          await load();
        } catch (e) {
          setNotice({ ok: false, text: e instanceof Error ? e.message : String(e) });
        } finally {
          setSaving(false);
        }
      }

      return h('div', { style: S.wrap },
        h('div', { style: S.card },
          h('div', { style: S.h2 }, '任务中心'),
          h('div', { style: S.note }, d.path || ''),
          h('div', { style: S.note }, '模式 ' + (d.mode || '?') + ' · tick ' + (d.tickMs || '?') + 'ms · 共 ' + tasks.length + ' 个任务'),
        ),

        h('div', { style: S.card },
          h('div', { style: S.h2 }, '① 总闸'),
          h('label', { style: { display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' } },
            h('input', {
              type: 'checkbox',
              checked: master === true,
              onChange: (e) => setDraft({ ...draft, masterEnabled: e.target.checked }),
            }),
            h('span', null, '允许任务执行')),
          master === false ? h('div', { style: S.warn }, '⚠️ 总闸已关：所有任务都不会执行（不写 journal）') : null,
        ),

        h('div', { style: S.card },
          h('div', { style: S.h2 }, '② 来源闸'),
          h('div', { style: S.note }, '关掉某个来源 = 该来源的全部任务停摆'),
          ['ext', 'plugin'].map((o) => {
            const off = owners.indexOf(o) >= 0;
            const cnt = o === 'ext' ? extCount : pluginCount;
            return h('label', { key: o, style: { display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', padding: '4px 0' } },
              h('input', {
                type: 'checkbox',
                checked: !off,
                onChange: (e) => {
                  const next = owners.filter((x) => x !== o);
                  if (!e.target.checked) next.push(o);
                  setDraft({ ...draft, disabledOwners: next });
                },
              }),
              h('span', null, (o === 'ext' ? '扩展包（ext）' : '插件（plugin）') + ' · ' + cnt + ' 个任务'));
          }),
        ),

        h('div', { style: S.card },
          h('div', { style: S.h2 }, '③ 单任务（' + onCount + ' / ' + tasks.length + ' 开启）'),
          tasks.map((t) => {
            const on = draft && draft.tasks ? draft.tasks[t.id] : t.enabled;
            return h('div', { key: t.id, style: S.row },
              h('input', {
                type: 'checkbox',
                checked: on === true,
                onChange: (e) => setDraft({ ...draft, tasks: { ...draft.tasks, [t.id]: e.target.checked } }),
              }),
              h('div', { style: S.name },
                h('div', null, t.run || t.id),
                t.note ? h('div', { style: S.note }, t.note) : null),
              h('span', { style: S.tag }, t.owner),
              t.everyMs ? h('span', { style: S.tag }, fmtEvery(t.everyMs)) : null);
          }),
        ),

        h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 } },
          h('button', {
            type: 'button',
            style: { ...S.btn, opacity: saving ? 0.55 : 1 },
            disabled: saving,
            onClick: save,
          }, saving ? '保存中…' : '保存'),
          h('button', { type: 'button', style: S.btn, onClick: load, disabled: saving }, '重新读取')),

        notice ? h('div', { style: notice.ok ? S.ok : S.err }, notice.text) : null,
      );
    }


    /* ──────────────────────────────────────────────────────────────
     * 执行历史面板（2026-12-07 新增）
     *
     * 读 journal（调度器写的执行日志），展示「谁在跑、跑得怎么样」。
     * 只读 —— 不改任何任务状态。
     * ────────────────────────────────────────────────────────────── */
    const JOURNAL_API = '/bnntasks/journal';

    const HS = {
      wrap: { display: 'flex', flexDirection: 'column', gap: 10, padding: '2px 0' },
      hint: { fontSize: 11, opacity: .55, lineHeight: 1.6 },
      bar: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', paddingBottom: 8, borderBottom: '1px solid rgba(128,128,128,.15)' },
      btn: { fontSize: 11, padding: '4px 10px', borderRadius: 3, border: '1px solid rgba(128,128,128,.28)', background: 'transparent', color: 'inherit', cursor: 'pointer' },
      btnOn: { fontSize: 11, padding: '4px 10px', borderRadius: 3, border: '1px solid #e91e63', background: 'rgba(233,30,99,.12)', color: '#e91e63', cursor: 'pointer' },
      row: { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid rgba(128,128,128,.08)' },
      name: { fontSize: 12, fontFamily: 'monospace', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      stat: (n, color) => ({ fontSize: 11, minWidth: 26, textAlign: 'right', color: n > 0 ? color : 'rgba(128,128,128,.35)' }),
      time: { fontSize: 10, opacity: .45, minWidth: 42, textAlign: 'right' },
      err: { fontSize: 11, padding: 8, borderRadius: 3, background: 'rgba(244,67,54,.12)', color: '#f44336' },
    };

    function HistoryPanel() {
      const [state, setState] = React.useState({ loading: true, error: '', items: [], dates: [], date: '' });

      const load = React.useCallback(async (date) => {
        setState((s) => Object.assign({}, s, { loading: true, error: '' }));
        try {
          const tk = await ensureToken();
          const url = JOURNAL_API + (date ? '?date=' + encodeURIComponent(date) : '');
          const res = await fetch(url, { headers: { 'x-bnntasks-token': tk || '' } });
          const j = await res.json();
          if (!j || !j.ok) throw new Error((j && j.error) || 'read-failed');
          setState({ loading: false, error: '', items: j.items || [], dates: j.dates || [], date: j.date || '' });
        } catch (e) {
          setState({ loading: false, error: String((e && e.message) || e), items: [], dates: [], date: '' });
        }
      }, []);

      React.useEffect(() => { load(); }, [load]);

      if (state.loading) return h('div', { style: HS.hint }, '读取执行记录…');
      if (state.error) return h('div', { style: HS.err }, '读不到执行记录：' + state.error);

      const fmt = (ts) => {
        if (!ts) return '—';
        const d = new Date(ts);
        const pad = (n) => String(n).padStart(2, '0');
        return pad(d.getHours()) + ':' + pad(d.getMinutes());
      };

      return h('div', { style: HS.wrap },
        h('div', { style: HS.hint }, '调度器每次执行都会写 journal。这里显示最近的状态。只读，不影响任务。'),

        state.dates.length > 0 && h('div', { style: HS.bar },
          state.dates.slice(0, 7).map((d) => h('button', {
            key: d,
            style: d === state.date ? HS.btnOn : HS.btn,
            onClick: () => load(d),
          }, d.slice(5)))),

        state.items.length === 0 && h('div', { style: HS.hint }, '今天还没有执行记录'),

        state.items.map((it) => h('div', { key: it.taskId, style: HS.row },
          h('span', { style: HS.name }, it.taskId),
          h('span', { style: HS.stat(it.ok, '#4caf50') }, String(it.ok)),
          h('span', { style: HS.stat(it.skip, '#ff9800') }, String(it.skip)),
          h('span', { style: HS.stat(it.fail, '#f44336') }, String(it.fail)),
          h('span', { style: HS.time }, fmt(it.lastAt)),
        )),

        state.items.length > 0 && h('div', { style: HS.hint },
          '共 ' + state.items.length + ' 个任务 ｜ 绿=成功 橙=跳过 红=失败'),
      );
    }
    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'bnntasks',
          order: 33,
          label: () => '任务中心',
        }, Section));

        // 执行历史（独立一页，只读）
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'bnntasks-history',
          order: 34,
          label: () => '执行历史',
        }, HistoryPanel));
      },
    };
  },
});
