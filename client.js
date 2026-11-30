/**
 * Rules plugin — Client half.
 *
 * Adds a Rules page under Settings. The page edits the Host plugin's volatile
 * config through the shared configuration-form service, so saving updates the
 * running prompt sections immediately without restarting anything.
 */

window.__ModuleLoader__.load({
  id: 'dsh-plugin-rules',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const ENTRY_ID = 'rules-plugin'
    const NS = 'rules-plugin'
    const EDITOR_ID = 'dsh-rules-editor'

    const MESSAGES = {
      zh: {
        nav: '规则',
        title: '全局规则',
        badge: '最高优先级',
        intro:
          '这些规则会写入每一次模型请求的系统提示，并置于最高优先级，对所有模型生效。模型必须严格遵守，禁止跳过、选择性执行或以任何理由不执行。',
        scopeNote: '保存在当前 Profile，对所有会话、子代理和模型生效。',
        enabled: '启用全局规则',
        enabledHint: '关闭后规则仍然保留，但不再写入模型请求。',
        editorLabel: '规则内容',
        editorHint: '每行一条规则，空行会被忽略。保存后立即生效，无需重启。',
        placeholder:
          '例如：\n始终使用简体中文回答。\n修改文件前先说明计划。\n禁止删除用户数据。',
        save: '保存并应用',
        saving: '保存中…',
        saved: '已保存，下一次模型请求立即生效。',
        savedDisabled: '已保存，但全局规则当前已关闭；启用后才会写入模型请求。',
        enabledNotice: '已启用，规则将进入下一次模型请求。',
        disabledNotice: '已关闭，规则不再进入模型请求，但内容已保留。',
        error: '保存失败，请重试。',
        dirty: '有未保存的修改。',
        count: '共 {count} 条规则',
        countEmpty: '尚未写入规则',
        loading: '正在加载规则…',
        unavailable: '当前 Profile 未提供可编辑的规则配置。',
        readonly: '当前配置为只读，无法保存。',
        reset: '还原',
      },
      en: {
        nav: 'Rules',
        title: 'Global rules',
        badge: 'Highest priority',
        intro:
          'These rules are written into the system prompt of every model request at the highest priority and apply to every model. The model must follow them strictly; skipping, selecting only some, or not executing them for any reason is forbidden.',
        scopeNote: 'Stored in this profile and applied to every session, subagent, and model.',
        enabled: 'Enable global rules',
        enabledHint: 'When off, the rules are kept but no longer enter model requests.',
        editorLabel: 'Rules',
        editorHint: 'One rule per line; blank lines are ignored. Changes apply immediately without a restart.',
        placeholder:
          'For example:\nAlways answer in Simplified Chinese.\nExplain the plan before editing files.\nNever delete user data.',
        save: 'Save and apply',
        saving: 'Saving…',
        saved: 'Saved. The rules apply to the next model request.',
        savedDisabled: 'Saved, but global rules are currently off; they enter model requests only after you enable them.',
        enabledNotice: 'Enabled. The rules will enter the next model request.',
        disabledNotice: 'Disabled. The rules no longer enter model requests, but their text is kept.',
        error: 'Save failed. Please try again.',
        dirty: 'Unsaved changes.',
        count: '{count} rules',
        countEmpty: 'No rules yet',
        loading: 'Loading rules…',
        unavailable: 'This profile does not expose an editable rules configuration.',
        readonly: 'This configuration is read-only.',
        reset: 'Revert',
      },
    }

    const STYLES = `
      .dsh-rules-page { display:flex; flex-direction:column; gap:20px; max-width:780px; padding-bottom:24px; }
      .dsh-rules-header { display:flex; flex-direction:column; gap:8px; }
      .dsh-rules-title-row { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
      .dsh-rules-title { margin:0; font-size:18px; font-weight:600; color:var(--dsw-alias-label-primary); }
      .dsh-rules-badge { font-size:11px; line-height:18px; padding:0 8px; border-radius:999px; border:1px solid var(--dsw-alias-border-l2); color:var(--dsw-alias-brand-primary); white-space:nowrap; }
      .dsh-rules-scope { font-size:12px; color:var(--dsw-alias-label-secondary); }
      .dsh-rules-intro { margin:0; font-size:13px; line-height:1.65; color:var(--dsw-alias-label-secondary); }
      .dsh-rules-card { display:flex; flex-direction:column; gap:18px; padding:18px; border:1px solid var(--dsw-alias-border-l1); border-radius:12px; background:var(--dsw-alias-bg-layer-1); }
      .dsh-rules-toggle { display:flex; align-items:flex-start; gap:10px; cursor:pointer; }
      .dsh-rules-toggle input { margin:3px 0 0; accent-color:var(--dsw-alias-brand-primary); }
      .dsh-rules-toggle input:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
      .dsh-rules-toggle-text { display:flex; flex-direction:column; gap:3px; }
      .dsh-rules-toggle-label { font-size:13px; font-weight:600; color:var(--dsw-alias-label-primary); }
      .dsh-rules-toggle-hint { font-size:12px; line-height:1.5; color:var(--dsw-alias-label-secondary); }
      .dsh-rules-field { display:flex; flex-direction:column; gap:8px; }
      .dsh-rules-field-head { display:flex; align-items:baseline; justify-content:space-between; gap:12px; }
      .dsh-rules-label { font-size:13px; font-weight:600; color:var(--dsw-alias-label-primary); }
      .dsh-rules-count { font-size:12px; color:var(--dsw-alias-label-secondary); }
      .dsh-rules-editor { width:100%; box-sizing:border-box; min-height:260px; resize:vertical; padding:12px 14px; border-radius:8px; border:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); font:13px/1.65 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; outline:none; }
      .dsh-rules-editor:focus { border-color:var(--dsw-alias-brand-primary); }
      .dsh-rules-editor::placeholder { color:var(--dsw-alias-label-secondary); opacity:.7; }
      .dsh-rules-editor:disabled { opacity:.65; cursor:default; }
      .dsh-rules-hint { margin:0; font-size:12px; line-height:1.5; color:var(--dsw-alias-label-secondary); }
      .dsh-rules-actions { display:flex; align-items:center; gap:10px; justify-content:flex-end; flex-wrap:wrap; }
      .dsh-rules-status { margin-right:auto; font-size:12px; color:var(--dsw-alias-label-secondary); }
      .dsh-rules-status[data-tone="error"] { color:var(--dsw-alias-state-error-primary); }
      .dsh-rules-button { border:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); border-radius:8px; padding:7px 14px; font-size:13px; cursor:pointer; }
      .dsh-rules-button:hover:not(:disabled) { border-color:var(--dsw-alias-brand-primary); color:var(--dsw-alias-brand-primary); }
      .dsh-rules-button:disabled { opacity:.55; cursor:default; }
      .dsh-rules-button:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
      .dsh-rules-button-primary { border-color:var(--dsw-alias-brand-primary); color:var(--dsw-alias-brand-primary); }
      .dsh-rules-button-secondary { background:transparent; border-color:transparent; color:var(--dsw-alias-label-secondary); }
      .dsh-rules-muted { font-size:13px; line-height:1.6; color:var(--dsw-alias-label-secondary); }
      .dsh-rules-notice { margin:0; padding:10px 12px; border-radius:8px; border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-2); font-size:12px; line-height:1.5; color:var(--dsw-alias-label-secondary); }
      @media (max-width:520px) {
        .dsh-rules-actions { justify-content:flex-start; }
        .dsh-rules-status { width:100%; margin-right:0; }
      }
    `

    function RulesPage(props) {
      const t = props.t ?? (key => key)
      const form = React.useMemo(() => props.ctx.configForms.get(ENTRY_ID), [])
      const subscribe = React.useCallback(listener => form.subscribe(listener), [form])
      const getSnapshot = React.useCallback(() => form.getSnapshot(), [form])
      const snapshot = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
      const [draft, setDraft] = React.useState(null)
      const [pending, setPending] = React.useState(false)
      const [status, setStatus] = React.useState(null)

      const storedRules = React.useMemo(() => {
        const value = snapshot.value
        const raw = value !== null && typeof value === 'object' && Array.isArray(value.rules) ? value.rules : []
        return raw.filter(rule => typeof rule === 'string')
      }, [snapshot.value])
      const enabled = snapshot.value === null || typeof snapshot.value !== 'object' || snapshot.value.enabled !== false
      const editable = snapshot.status === 'ready' && snapshot.writable !== false
      const text = draft === null ? storedRules.join('\n') : draft
      const draftRules = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
      const dirty = draft !== null && text !== storedRules.join('\n')
      const countText = draftRules.length === 0 ? t('countEmpty') : t('count').replace('{count}', String(draftRules.length))

      const save = async () => {
        if (!editable || pending) return
        setPending(true)
        setStatus(null)
        let ok = false
        try {
          ok = await form.set('rules', draftRules)
        } catch (_error) {
          ok = false
        }
        setPending(false)
        if (ok) {
          setDraft(null)
          setStatus(enabled ? 'saved' : 'savedDisabled')
        } else {
          setStatus('error')
        }
      }

      const toggle = async () => {
        if (!editable || pending) return
        setPending(true)
        setStatus(null)
        let ok = false
        try {
          ok = await form.set('enabled', !enabled)
        } catch (_error) {
          ok = false
        }
        setPending(false)
        setStatus(ok ? (enabled ? 'disabled' : 'enabled') : 'error')
      }

      if (snapshot.status === 'loading') {
        return h('div', { className: 'dsh-rules-page' },
          h('style', null, STYLES),
          h('p', { className: 'dsh-rules-muted' }, t('loading')))
      }
      if (snapshot.status === 'unavailable') {
        return h('div', { className: 'dsh-rules-page' },
          h('style', null, STYLES),
          h('p', { className: 'dsh-rules-muted' }, t('unavailable')))
      }

      const statusText = status === 'saved'
        ? t('saved')
        : status === 'savedDisabled'
          ? t('savedDisabled')
          : status === 'enabled'
            ? t('enabledNotice')
            : status === 'disabled'
              ? t('disabledNotice')
              : status === 'error'
                ? t('error')
                : dirty
                  ? t('dirty')
                  : ''
      return h('div', { className: 'dsh-rules-page' },
        h('style', null, STYLES),
        h('header', { className: 'dsh-rules-header' },
          h('div', { className: 'dsh-rules-title-row' },
            h('h2', { className: 'dsh-rules-title' }, t('title')),
            h('span', { className: 'dsh-rules-badge' }, t('badge')),
            h('span', { className: 'dsh-rules-scope' }, t('scopeNote'))),
          h('p', { className: 'dsh-rules-intro' }, t('intro'))),
        h('section', { className: 'dsh-rules-card' },
          h('label', { className: 'dsh-rules-toggle' },
            h('input', {
              type: 'checkbox',
              checked: enabled,
              disabled: !editable || pending,
              onChange: toggle,
              'aria-label': t('enabled'),
              'aria-describedby': 'dsh-rules-enabled-hint',
            }),
            h('span', { className: 'dsh-rules-toggle-text' },
              h('span', { className: 'dsh-rules-toggle-label' }, t('enabled')),
              h('span', { id: 'dsh-rules-enabled-hint', className: 'dsh-rules-toggle-hint' }, t('enabledHint')))),
          h('div', { className: 'dsh-rules-field' },
            h('div', { className: 'dsh-rules-field-head' },
              h('label', { className: 'dsh-rules-label', htmlFor: EDITOR_ID }, t('editorLabel')),
              h('span', { className: 'dsh-rules-count' }, countText)),
            h('textarea', {
              id: EDITOR_ID,
              className: 'dsh-rules-editor',
              value: text,
              placeholder: t('placeholder'),
              spellCheck: false,
              rows: 12,
              'aria-describedby': 'dsh-rules-editor-hint',
              disabled: !editable || pending,
              onChange: event => {
                setDraft(event.target.value)
                if (status !== null) setStatus(null)
              },
              onKeyDown: event => {
                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                  event.preventDefault()
                  void save()
                }
              },
            }),
            h('p', { id: 'dsh-rules-editor-hint', className: 'dsh-rules-hint' }, t('editorHint'))),
          !editable ? h('p', { className: 'dsh-rules-notice' }, t('readonly')) : null,
          h('div', { className: 'dsh-rules-actions' },
            h('span', {
              className: 'dsh-rules-status',
              role: 'status',
              'aria-live': 'polite',
              'data-tone': status === 'error' ? 'error' : undefined,
            }, statusText),
            dirty
              ? h('button', {
                type: 'button',
                className: 'dsh-rules-button dsh-rules-button-secondary',
                disabled: pending,
                onClick: () => {
                  setDraft(null)
                  setStatus(null)
                },
              }, t('reset'))
              : null,
            h('button', {
              type: 'button',
              className: 'dsh-rules-button dsh-rules-button-primary',
              disabled: pending || !editable,
              onClick: save,
            }, pending ? t('saving') : t('save')))))
    }

    function RulesIcon(props) {
      const size = typeof props.size === 'number' ? props.size : 18
      const color = props.active ? 'var(--dsw-alias-brand-primary)' : 'currentColor'
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 36 36',
        fill: 'none',
        'aria-hidden': true,
      },
      h('path', {
        d: 'M11 7.5h11.5L27 12v16.5a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2v-19a2 2 0 0 1 2-2Z',
        stroke: color,
        strokeWidth: 2,
        strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M22 7.5V12h4.5',
        stroke: color,
        strokeWidth: 2,
        strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M13.5 17h9M13.5 21h9M13.5 25h5',
        stroke: color,
        strokeWidth: 2,
        strokeLinecap: 'round',
      }))
    }

    return {
      inject: ['slots', 'locale', 'configForms'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, MESSAGES), 'rules-plugin: dictionaries')
        const t = ctx.locale.bind(NS)

        function Page(props) {
          return h(RulesPage, { ...props, ctx })
        }

        ctx.effect(() => ctx.configForms.whileServed([ENTRY_ID], () => {
          const page = ctx.slots.inject('settings.section', () => ctx.slots.register({
            name: 'settings.section',
            id: 'rules',
            order: 16,
            label: () => t('nav'),
            locale: NS,
          }, Page))
          const icon = ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
            name: 'settings.section.icon',
            id: 'rules',
          }, RulesIcon))
          return () => {
            page()
            icon()
          }
        }), 'rules-plugin: settings page')
      },
    }
  },
})
