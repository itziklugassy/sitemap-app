import React, { useState, useEffect, useRef, useCallback } from 'react'
import { dbGet, dbSet } from './storage'
import { treeToFlat, flatToTree, applyMove, canMove, addSibling, addChild, deleteItem, updateLabel, updateType, uid, clone } from './treeUtils'
import { DEFAULT_TREE } from './defaultData'

// ── Color config ──────────────────────────────────────────────────────────────
const COLORS = {
  category:    { bg: '#f5f0ff', border: '#7c3aed', text: '#4c1d95',  dot: '#7c3aed',  label: 'קטגוריה' },
  subcategory: { bg: '#fffbeb', border: '#d97706', text: '#92400e',  dot: '#d97706',  label: 'תת-קטגוריה' },
  page:        { bg: '#f0fdf4', border: '#16a34a', text: '#14532d',  dot: '#16a34a',  label: 'עמוד' },
}

const MAX_HISTORY = 50
const SAVE_KEY = 'siteTree'
const TRASH_KEY = 'siteTrash'
const PROJ_KEY  = 'siteProjects'

// ── Helpers ───────────────────────────────────────────────────────────────────
function Dot({ color }) {
  return <span style={{ width: 9, height: 9, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }} />
}

function Btn({ children, onClick, bg = '#7c3aed', color = '#fff', disabled = false, title = '' }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={{
        background: disabled ? '#e5e7eb' : bg,
        color: disabled ? '#9ca3af' : color,
        border: 'none', borderRadius: 6, padding: '3px 9px', fontSize: 12,
        cursor: disabled ? 'not-allowed' : 'pointer', fontWeight: 700,
        flexShrink: 0, lineHeight: 1.6, transition: 'opacity .1s',
      }}
    >{children}</button>
  )
}

// ── Row editor ────────────────────────────────────────────────────────────────
function Row({ row, rows, dispatch, editingId, setEditingId }) {
  const c = COLORS[row.type] || COLORS.page
  const isEditing = editingId === row.id
  const inputRef = useRef(null)

  useEffect(() => { if (isEditing && inputRef.current) inputRef.current.focus() }, [isEditing])

  const mv = dir => dispatch({ type: 'MOVE', id: row.id, dir })
  const del = () => dispatch({ type: 'DELETE', id: row.id })

  return (
    <div
      className="fade-in"
      style={{
        marginRight: row.depth * 26,
        marginBottom: 3,
        display: 'flex',
        alignItems: 'center',
        gap: 5,
        background: c.bg,
        border: `1.5px solid ${isEditing ? '#7c3aed' : c.border}`,
        borderRadius: 8,
        padding: '5px 8px',
        boxShadow: isEditing ? '0 0 0 2px #c4b5fd' : '0 1px 3px rgba(0,0,0,.06)',
        transition: 'box-shadow .1s',
      }}
    >
      {/* Depth indicator */}
      <Dot color={c.dot} />

      {/* Label — click to edit */}
      {isEditing ? (
        <input
          ref={inputRef}
          value={row.label}
          onChange={e => dispatch({ type: 'LABEL', id: row.id, label: e.target.value })}
          onBlur={() => setEditingId(null)}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') setEditingId(null) }}
          style={{
            flex: 1, border: 'none', outline: 'none', background: 'transparent',
            fontSize: 14, fontWeight: row.depth === 0 ? 700 : 400,
            color: c.text, direction: 'rtl', fontFamily: 'inherit',
          }}
        />
      ) : (
        <span
          onClick={() => setEditingId(row.id)}
          style={{
            flex: 1, fontSize: 14, fontWeight: row.depth === 0 ? 700 : 400,
            color: c.text, cursor: 'text', userSelect: 'none',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}
          title="לחץ לעריכה"
        >{row.label}</span>
      )}

      {/* Type selector */}
      <select
        value={row.type}
        onChange={e => dispatch({ type: 'TYPE', id: row.id, t: e.target.value })}
        style={{
          border: `1px solid ${c.border}`, borderRadius: 5, padding: '2px 4px',
          fontSize: 11, background: '#fff', color: c.text, cursor: 'pointer', flexShrink: 0,
        }}
      >
        <option value="category">קטגוריה</option>
        <option value="subcategory">תת-קטגוריה</option>
        <option value="page">עמוד</option>
      </select>

      {/* Badge */}
      <span style={{
        fontSize: 10, color: c.dot, border: `1px solid ${c.border}`,
        borderRadius: 10, padding: '1px 7px', background: '#fff', flexShrink: 0,
      }}>{c.label}</span>

      {/* Move buttons */}
      <Btn onClick={() => mv('up')}  disabled={!canMove(rows, row.id, 'up')}   title="הזז למעלה">↑</Btn>
      <Btn onClick={() => mv('down')} disabled={!canMove(rows, row.id, 'down')} title="הזז למטה">↓</Btn>
      <Btn onClick={() => mv('out')} disabled={!canMove(rows, row.id, 'out')} bg="#fef9c3" color="#92400e" title="הוצא רמה">◀</Btn>
      <Btn onClick={() => mv('in')}  disabled={!canMove(rows, row.id, 'in')}  bg="#fef9c3" color="#92400e" title="הכנס רמה">▶</Btn>

      {/* Add */}
      <Btn onClick={() => dispatch({ type: 'ADD_SIBLING', id: row.id })} bg="#7c3aed" title="הוסף אחרי">+</Btn>
      <Btn onClick={() => dispatch({ type: 'ADD_CHILD', id: row.id })}   bg="#a855f7" title="הוסף תת-פריט">+▼</Btn>

      {/* Delete */}
      <Btn onClick={del} bg="#fee2e2" color="#dc2626" title="מחק (לאשפה)">🗑</Btn>
    </div>
  )
}

// ── Trash panel ───────────────────────────────────────────────────────────────
function TrashPanel({ trash, onRestore, onPermanentDelete, onClear }) {
  if (!trash.length) return (
    <div style={{ textAlign: 'center', padding: '60px 20px', color: '#a78bfa' }}>
      <div style={{ fontSize: 48, marginBottom: 12 }}>🗑️</div>
      <div style={{ fontSize: 14 }}>האשפה ריקה</div>
    </div>
  )
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <span style={{ color: '#888', fontSize: 13 }}>{trash.length} פריטים</span>
        <button onClick={onClear} style={{ background: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: 6, padding: '4px 12px', fontSize: 12, cursor: 'pointer', fontWeight: 700 }}>נקה הכל</button>
      </div>
      {trash.map((item, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', background: '#fff', border: '1.5px solid #fecaca', borderRadius: 8, marginBottom: 6 }}>
          <span style={{ flex: 1, fontSize: 13, color: '#444', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {item.rows[0].label}
            {item.rows.length > 1 && <span style={{ fontSize: 10, color: '#aaa', marginRight: 6 }}>+{item.rows.length - 1} ילדים</span>}
          </span>
          <span style={{ fontSize: 10, color: '#bbb', flexShrink: 0 }}>{item.time}</span>
          <button onClick={() => onRestore(i)} style={{ background: '#d1fae5', border: 'none', borderRadius: 5, padding: '3px 10px', fontSize: 12, cursor: 'pointer', color: '#065f46', fontWeight: 700 }}>↩ שחזר</button>
          <button onClick={() => onPermanentDelete(i)} style={{ background: '#fee2e2', border: 'none', borderRadius: 5, padding: '3px 8px', fontSize: 12, cursor: 'pointer', color: '#dc2626' }}>✕</button>
        </div>
      ))}
    </div>
  )
}

// ── Preview panel ─────────────────────────────────────────────────────────────
function Preview({ rows }) {
  const tree = flatToTree(rows)
  return (
    <div style={{ background: '#fff', borderRadius: 12, overflow: 'hidden', border: '1px solid #e2e8f0', boxShadow: '0 4px 24px rgba(0,0,0,.08)' }}>
      {/* Browser chrome */}
      <div style={{ background: '#f1f5f9', padding: '8px 14px', display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', gap: 5 }}>{['#f87171','#fbbf24','#34d399'].map((c,i)=><div key={i} style={{ width: 10, height: 10, borderRadius: '50%', background: c }}/>)}</div>
        <div style={{ flex: 1, background: '#fff', borderRadius: 20, padding: '3px 14px', fontSize: 11, color: '#94a3b8', border: '1px solid #e2e8f0' }}>🔒 www.yoursite.com</div>
      </div>
      {/* Nav */}
      <div style={{ background: '#4c1d95', padding: '0 20px', display: 'flex', gap: 2, overflowX: 'auto' }}>
        {tree.filter(n => n.type === 'category' || n.type === 'page').map(cat => (
          <NavItem key={cat.id} node={cat} />
        ))}
      </div>
      {/* Sitemap grid */}
      <div style={{ padding: 20, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        {tree.map(cat => (
          <div key={cat.id} style={{ background: '#f5f0ff', border: '1.5px solid #7c3aed', borderRadius: 10, padding: '10px 14px', minWidth: 150, maxWidth: 220 }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: '#4c1d95', marginBottom: 6 }}>{cat.label}</div>
            {(cat.children || []).map(ch => (
              <div key={ch.id}>
                <div style={{ fontSize: 11, color: '#6b21a8', borderTop: '1px solid #e9d5ff', padding: '2px 0', marginTop: 2, fontWeight: 600 }}>{ch.label}</div>
                {(ch.children || []).map(sub => (
                  <div key={sub.id} style={{ fontSize: 10, color: '#7c3aed', paddingRight: 8 }}>↳ {sub.label}</div>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function NavItem({ node }) {
  const [open, setOpen] = useState(false)
  const has = node.children && node.children.length > 0
  return (
    <div style={{ position: 'relative' }} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <div style={{ padding: '10px 14px', fontSize: 13, fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', cursor: 'default', borderBottom: open ? '2px solid #c4b5fd' : '2px solid transparent', transition: 'border .12s' }}>
        {node.label}
      </div>
      {open && has && (
        <div style={{ position: 'absolute', top: '100%', right: 0, zIndex: 50, background: '#fff', borderRadius: '0 0 10px 10px', border: '1px solid #e9d5ff', boxShadow: '0 8px 24px rgba(0,0,0,.12)', padding: '12px 16px', minWidth: 180, direction: 'rtl' }}>
          {node.children.map(ch => (
            <div key={ch.id}>
              {ch.children && ch.children.length > 0 ? (
                <>
                  <div style={{ fontWeight: 700, fontSize: 12, color: '#6b21a8', marginBottom: 4, paddingBottom: 3, borderBottom: '1px solid #f3e8ff' }}>{ch.label}</div>
                  {ch.children.map(sub => (
                    <div key={sub.id} style={{ fontSize: 12, color: '#4c1d95', padding: '2px 6px', cursor: 'pointer' }}>{sub.label}</div>
                  ))}
                </>
              ) : (
                <div style={{ fontSize: 12, color: '#4c1d95', padding: '3px 0', cursor: 'pointer' }}>{ch.label}</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Projects sidebar ──────────────────────────────────────────────────────────
function ProjectsSidebar({ projects, activeId, onSelect, onNew, onDelete, onRename }) {
  const [editing, setEditing] = useState(null)
  const [name, setName] = useState('')
  return (
    <div style={{ width: 200, background: '#fff', borderLeft: '1px solid #e9d5ff', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
      <div style={{ padding: '12px 14px', borderBottom: '1px solid #f3e8ff', fontWeight: 700, fontSize: 13, color: '#4c1d95', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>📁 פרויקטים</span>
        <button onClick={onNew} style={{ background: '#7c3aed', color: '#fff', border: 'none', borderRadius: 6, padding: '2px 8px', fontSize: 12, cursor: 'pointer', fontWeight: 700 }}>+</button>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
        {projects.map(p => (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 12px', background: p.id === activeId ? '#f5f0ff' : 'transparent', borderRight: p.id === activeId ? '3px solid #7c3aed' : '3px solid transparent', cursor: 'pointer' }}
            onClick={() => onSelect(p.id)}>
            {editing === p.id ? (
              <input value={name} onChange={e => setName(e.target.value)}
                onBlur={() => { onRename(p.id, name); setEditing(null); }}
                onKeyDown={e => { if (e.key === 'Enter') { onRename(p.id, name); setEditing(null); } }}
                autoFocus onClick={e => e.stopPropagation()}
                style={{ flex: 1, border: '1px solid #a78bfa', borderRadius: 4, padding: '1px 4px', fontSize: 12, fontFamily: 'inherit', direction: 'rtl' }}
              />
            ) : (
              <span style={{ flex: 1, fontSize: 13, color: p.id === activeId ? '#4c1d95' : '#555', fontWeight: p.id === activeId ? 700 : 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {p.name}
              </span>
            )}
            <button onClick={e => { e.stopPropagation(); setEditing(p.id); setName(p.name); }} style={{ background: 'none', border: 'none', fontSize: 12, cursor: 'pointer', opacity: .5, padding: '0 2px' }} title="שנה שם">✏️</button>
            <button onClick={e => { e.stopPropagation(); onDelete(p.id); }} style={{ background: 'none', border: 'none', fontSize: 12, cursor: 'pointer', opacity: .5, padding: '0 2px' }} title="מחק פרויקט">✕</button>
          </div>
        ))}
      </div>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN APP
// ══════════════════════════════════════════════════════════════════════════════
export default function App() {
  const [rows,     setRows]     = useState(null)
  const [history,  setHistory]  = useState([])
  const [trash,    setTrash]    = useState([])
  const [tab,      setTab]      = useState('edit')
  const [saveState,setSaveState]= useState('saved')
  const [editingId,setEditingId]= useState(null)
  const [projects, setProjects] = useState([])
  const [activeProj, setActiveProj] = useState(null)
  const [showSidebar, setShowSidebar] = useState(true)
  const [search, setSearch] = useState('')
  const fileRef = useRef(null)
  const saveTimer = useRef(null)
  const pending = useRef(null)

  // ── Boot ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    Promise.all([
      dbGet(SAVE_KEY),
      dbGet(TRASH_KEY),
      dbGet(PROJ_KEY),
    ]).then(([saved, savedTrash, savedProjects]) => {
      // Projects
      const projs = savedProjects || [{ id: 'default', name: 'עצמל\'ה' }]
      setProjects(projs)
      const active = projs[0].id
      setActiveProj(active)

      // Tree
      const tree = (saved && saved[active]) ? saved[active].tree : DEFAULT_TREE
      setRows(treeToFlat(tree))
      setHistory((saved && saved[active]) ? (saved[active].history || []) : [])

      // Trash
      setTrash(Array.isArray(savedTrash) ? savedTrash : [])
    }).catch(() => {
      setProjects([{ id: 'default', name: 'עצמל\'ה' }])
      setActiveProj('default')
      setRows(treeToFlat(DEFAULT_TREE))
    })
  }, [])

  // ── Save (debounced, per project) ─────────────────────────────────────────
  const scheduleSave = useCallback((newRows, newHist, projId) => {
    setSaveState('saving')
    pending.current = { rows: newRows, history: newHist, projId: projId || activeProj }
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(async () => {
      try {
        const p = pending.current
        if (!p) return
        const existing = (await dbGet(SAVE_KEY)) || {}
        existing[p.projId] = { tree: flatToTree(p.rows), history: p.history }
        await dbSet(SAVE_KEY, existing)
        setSaveState('saved')
      } catch { setSaveState('error') }
    }, 400)
  }, [activeProj])

  // ── Mutate ────────────────────────────────────────────────────────────────
  const mutate = useCallback((fn) => {
    setRows(prev => {
      const next = fn(prev)
      const newHist = [prev, ...history].slice(0, MAX_HISTORY)
      setHistory(newHist)
      scheduleSave(next, newHist)
      return next
    })
  }, [history, scheduleSave])

  // ── Dispatch ──────────────────────────────────────────────────────────────
  const dispatch = useCallback((action) => {
    switch (action.type) {
      case 'MOVE':
        mutate(rs => applyMove(rs, action.id, action.dir))
        break
      case 'LABEL':
        setRows(rs => {
          const next = updateLabel(rs, action.id, action.label)
          scheduleSave(next, history)
          return next
        })
        break
      case 'TYPE':
        mutate(rs => updateType(rs, action.id, action.t))
        break
      case 'ADD_SIBLING':
        mutate(rs => addSibling(rs, action.id))
        break
      case 'ADD_CHILD':
        mutate(rs => addChild(rs, action.id))
        break
      case 'DELETE': {
        setRows(prev => {
          const { rows: next, deleted } = deleteItem(prev, action.id)
          if (deleted.length) {
            const newTrash = [{ rows: deleted, time: new Date().toLocaleString('he-IL') }, ...trash].slice(0, 60)
            setTrash(newTrash)
            dbSet(TRASH_KEY, newTrash).catch(() => {})
          }
          const newHist = [prev, ...history].slice(0, MAX_HISTORY)
          setHistory(newHist)
          scheduleSave(next, newHist)
          return next
        })
        break
      }
    }
  }, [mutate, trash, history, scheduleSave])

  const undo = useCallback(() => {
    if (!history.length) return
    const [prev, ...rest] = history
    setHistory(rest)
    setRows(prev)
    scheduleSave(prev, rest)
  }, [history, scheduleSave])

  // ── Trash actions ─────────────────────────────────────────────────────────
  const restoreTrash = (i) => {
    const item = trash[i]
    const newTrash = trash.filter((_, j) => j !== i)
    setTrash(newTrash)
    dbSet(TRASH_KEY, newTrash).catch(() => {})
    mutate(rs => [...rs, ...item.rows])
  }
  const permanentDelete = (i) => {
    const newTrash = trash.filter((_, j) => j !== i)
    setTrash(newTrash)
    dbSet(TRASH_KEY, newTrash).catch(() => {})
  }
  const clearTrash = () => { setTrash([]); dbSet(TRASH_KEY, []).catch(() => {}) }

  // ── Projects ──────────────────────────────────────────────────────────────
  const switchProject = async (id) => {
    setActiveProj(id)
    try {
      const saved = await dbGet(SAVE_KEY) || {}
      const tree = saved[id] ? saved[id].tree : DEFAULT_TREE
      setRows(treeToFlat(tree))
      setHistory(saved[id] ? (saved[id].history || []) : [])
    } catch { setRows(treeToFlat(DEFAULT_TREE)) }
  }

  const newProject = async () => {
    const name = prompt('שם הפרויקט החדש:')
    if (!name) return
    const id = 'p' + Date.now()
    const newProjs = [...projects, { id, name }]
    setProjects(newProjs)
    await dbSet(PROJ_KEY, newProjs)
    switchProject(id)
  }

  const deleteProject = async (id) => {
    if (projects.length <= 1) return alert('לא ניתן למחוק את הפרויקט האחרון')
    if (!confirm('למחוק את הפרויקט?')) return
    const newProjs = projects.filter(p => p.id !== id)
    setProjects(newProjs)
    await dbSet(PROJ_KEY, newProjs)
    if (activeProj === id) switchProject(newProjs[0].id)
  }

  const renameProject = async (id, name) => {
    const newProjs = projects.map(p => p.id === id ? { ...p, name } : p)
    setProjects(newProjs)
    await dbSet(PROJ_KEY, newProjs)
  }

  // ── Import JSON ───────────────────────────────────────────────────────────
  const handleImport = (e) => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result)
        const tree = data.tree || data
        if (!Array.isArray(tree)) throw new Error('invalid')
        mutate(() => treeToFlat(tree))
        alert('✅ הקובץ נטען בהצלחה!')
      } catch { alert('❌ קובץ JSON לא תקין') }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  // ── Export JSON ───────────────────────────────────────────────────────────
  const handleExport = () => {
    if (!rows) return
    const tree = flatToTree(rows)
    const proj = projects.find(p => p.id === activeProj)
    const filename = `${(proj?.name || 'sitemap').replace(/\s/g,'_')}_${new Date().toISOString().slice(0,10)}.json`
    const a = document.createElement('a')
    a.href = 'data:application/json,' + encodeURIComponent(JSON.stringify({ tree }, null, 2))
    a.download = filename
    a.click()
  }

  // ── Filtered rows ─────────────────────────────────────────────────────────
  const filteredRows = rows && search.trim()
    ? rows.filter(r => r.label.toLowerCase().includes(search.toLowerCase()))
    : rows

  if (!rows) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', flexDirection: 'column', gap: 14, color: '#7c3aed', fontSize: 16 }}>
      <span style={{ fontSize: 32 }}>⚙️</span>
      <span>טוען נתונים...</span>
    </div>
  )

  const sc = { saving: { c: '#f59e0b', l: 'שומר...' }, saved: { c: '#22c55e', l: 'נשמר ✓' }, error: { c: '#ef4444', l: 'שגיאה!' } }[saveState] || { c: '#22c55e', l: '✓' }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>

      {/* ── TOP BAR ── */}
      <div style={{ background: '#fff', padding: '0 16px', boxShadow: '0 2px 10px rgba(124,58,237,.1)', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0, borderBottom: '2px solid #ede9fe', minHeight: 54 }}>
        {/* Logo */}
        <div style={{ fontWeight: 900, fontSize: 16, color: '#4c1d95', marginLeft: 8, whiteSpace: 'nowrap' }}>🗺️ Site Tree</div>

        {/* Project name */}
        <div style={{ fontSize: 13, color: '#7c3aed', fontWeight: 700, borderRight: '1px solid #e9d5ff', paddingRight: 12, marginRight: 4, whiteSpace: 'nowrap' }}>
          {projects.find(p => p.id === activeProj)?.name || ''}
        </div>

        {/* Save status */}
        <span className={saveState === 'saving' ? 'pulse' : ''} style={{ fontSize: 11, color: sc.c, fontWeight: 700, whiteSpace: 'nowrap' }}>● {sc.l}</span>
        <span style={{ fontSize: 11, color: '#aaa' }}>{rows.length} פריטים</span>

        <div style={{ flex: 1 }} />

        {/* Search */}
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="🔍 חיפוש..."
          style={{ border: '1.5px solid #e9d5ff', borderRadius: 8, padding: '5px 10px', fontSize: 13, fontFamily: 'inherit', direction: 'rtl', outline: 'none', width: 180 }}
        />

        {/* Actions */}
        <button onClick={undo} disabled={!history.length}
          style={{ padding: '6px 12px', borderRadius: 7, border: 'none', fontSize: 12, cursor: history.length ? 'pointer' : 'not-allowed', background: history.length ? '#ede9fe' : '#f3f4f6', color: history.length ? '#7c3aed' : '#ccc', fontWeight: 700 }}>
          ↩ {history.length > 0 && <span style={{ opacity: .6 }}>({history.length})</span>}
        </button>

        <button onClick={() => fileRef.current?.click()}
          style={{ padding: '6px 12px', borderRadius: 7, border: 'none', fontSize: 12, cursor: 'pointer', background: '#f0fdf4', color: '#166534', fontWeight: 700 }}>
          📂 טען JSON
        </button>
        <input ref={fileRef} type="file" accept=".json" onChange={handleImport} style={{ display: 'none' }} />

        <button onClick={handleExport}
          style={{ padding: '6px 12px', borderRadius: 7, border: 'none', fontSize: 12, cursor: 'pointer', background: '#f0fdf4', color: '#166534', fontWeight: 700 }}>
          ⬇️ שמור JSON
        </button>

        <button onClick={() => setTab(t => t === 'trash' ? 'edit' : 'trash')}
          style={{ padding: '6px 12px', borderRadius: 7, border: 'none', fontSize: 12, cursor: 'pointer', background: tab === 'trash' ? '#dc2626' : '#fee2e2', color: tab === 'trash' ? '#fff' : '#dc2626', fontWeight: 700 }}>
          🗑 {trash.length > 0 && <span style={{ background: '#dc2626', color: '#fff', borderRadius: 10, padding: '0 5px', fontSize: 10, marginRight: 3 }}>{trash.length}</span>}
        </button>

        <button onClick={() => setTab(t => t === 'preview' ? 'edit' : 'preview')}
          style={{ padding: '6px 12px', borderRadius: 7, border: 'none', fontSize: 12, cursor: 'pointer', background: tab === 'preview' ? '#7c3aed' : '#ede9fe', color: tab === 'preview' ? '#fff' : '#7c3aed', fontWeight: 700 }}>
          {tab === 'preview' ? '✏️ עריכה' : '👁️ תצוגה'}
        </button>

        <button onClick={() => setShowSidebar(s => !s)}
          style={{ padding: '6px 10px', borderRadius: 7, border: 'none', fontSize: 12, cursor: 'pointer', background: '#f3f4f6', color: '#888', fontWeight: 700 }}
          title="הצג/הסתר פרויקטים">
          {showSidebar ? '◀' : '📁'}
        </button>
      </div>

      {/* ── LEGEND ── */}
      <div style={{ background: '#fff', padding: '6px 16px', borderBottom: '1px solid #f3e8ff', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flexShrink: 0 }}>
        {Object.entries(COLORS).map(([t, c]) => (
          <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 5, background: c.bg, border: `1.5px solid ${c.border}`, borderRadius: 20, padding: '2px 10px', fontSize: 11, color: c.text }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: c.dot, display: 'inline-block' }} />
            {c.label}
          </div>
        ))}
        <span style={{ fontSize: 11, color: '#bbb', marginRight: 'auto' }}>↑↓ הזזה &nbsp;|&nbsp; ◀▶ הזחה רמה &nbsp;|&nbsp; + הוסף &nbsp;|&nbsp; לחץ שם לעריכה</span>
      </div>

      {/* ── BODY ── */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>

        {/* Main content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
          {tab === 'edit' && (
            <>
              {search && <div style={{ marginBottom: 10, color: '#7c3aed', fontSize: 12, fontWeight: 700 }}>מציג {filteredRows.length} תוצאות עבור "{search}" <button onClick={() => setSearch('')} style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontSize: 12 }}>✕ נקה</button></div>}

              <div>
                {(filteredRows || []).map(row => (
                  <Row key={row.id} row={row} rows={rows} dispatch={dispatch} editingId={editingId} setEditingId={setEditingId} />
                ))}
              </div>

              {/* Add root */}
              {!search && (
                <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px dashed #e9d5ff' }}>
                  <button
                    onClick={() => mutate(rs => [...rs, { id: uid(), label: 'קטגוריה חדשה', type: 'category', depth: 0 }])}
                    style={{ width: '100%', padding: 12, borderRadius: 8, border: '2px dashed #c4b5fd', background: 'transparent', color: '#7c3aed', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}
                  >
                    + הוסף קטגוריה ראשית
                  </button>
                </div>
              )}
            </>
          )}

          {tab === 'trash' && (
            <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 2px 8px rgba(0,0,0,.06)' }}>
              <h3 style={{ fontSize: 16, color: '#4c1d95', marginBottom: 16 }}>🗑️ אשפה</h3>
              <TrashPanel trash={trash} onRestore={restoreTrash} onPermanentDelete={permanentDelete} onClear={clearTrash} />
            </div>
          )}

          {tab === 'preview' && <Preview rows={rows} />}
        </div>

        {/* Projects sidebar */}
        {showSidebar && (
          <ProjectsSidebar
            projects={projects}
            activeId={activeProj}
            onSelect={switchProject}
            onNew={newProject}
            onDelete={deleteProject}
            onRename={renameProject}
          />
        )}
      </div>
    </div>
  )
}
