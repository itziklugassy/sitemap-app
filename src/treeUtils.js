let _n = Date.now()
export const uid = () => 'n' + (++_n)
export const clone = o => JSON.parse(JSON.stringify(o))

// Tree → flat list [{id, label, type, depth}]
export function treeToFlat(nodes, depth = 0, out = []) {
  for (const n of nodes) {
    out.push({ id: n.id, label: n.label, type: n.type, depth })
    treeToFlat(n.children || [], depth + 1, out)
  }
  return out
}

// Flat list → tree
export function flatToTree(rows) {
  const root = []
  const stack = [{ node: { children: root }, depth: -1 }]
  for (const r of rows) {
    const node = { id: r.id, label: r.label, type: r.type, children: [] }
    while (stack.length > 1 && stack[stack.length - 1].depth >= r.depth) stack.pop()
    stack[stack.length - 1].node.children.push(node)
    stack.push({ node, depth: r.depth })
  }
  return root
}

function blockEnd(rows, i) {
  let e = i + 1
  while (e < rows.length && rows[e].depth > rows[i].depth) e++
  return e
}

export function getBlock(rows, id) {
  const i = rows.findIndex(r => r.id === id)
  if (i === -1) return []
  return rows.slice(i, blockEnd(rows, i))
}

export function applyMove(rows, id, dir) {
  const rs = clone(rows)
  const i = rs.findIndex(r => r.id === id)
  if (i === -1) return rows
  const end = blockEnd(rs, i)

  if (dir === 'up') {
    let j = i - 1
    while (j >= 0 && rs[j].depth > rs[i].depth) j--
    if (j < 0 || rs[j].depth !== rs[i].depth) return rows
    const block = rs.splice(i, end - i)
    rs.splice(j, 0, ...block)
  } else if (dir === 'down') {
    if (end >= rs.length || rs[end].depth !== rs[i].depth) return rows
    const end2 = blockEnd(rs, end)
    const block = rs.splice(i, end - i)
    rs.splice(end2 - (end - i), 0, ...block)
  } else if (dir === 'in') {
    // indent: become child of previous sibling
    let j = i - 1
    while (j >= 0 && rs[j].depth > rs[i].depth) j--
    if (j < 0 || rs[j].depth !== rs[i].depth) return rows
    for (let k = i; k < end; k++) rs[k] = { ...rs[k], depth: rs[k].depth + 1 }
  } else if (dir === 'out') {
    if (rs[i].depth === 0) return rows
    for (let k = i; k < end; k++) rs[k] = { ...rs[k], depth: Math.max(0, rs[k].depth - 1) }
  }
  return rs
}

export function canMove(rows, id, dir) {
  const i = rows.findIndex(r => r.id === id)
  if (i === -1) return false
  const depth = rows[i].depth
  const end = blockEnd(rows, i)
  if (dir === 'up') {
    let j = i - 1
    while (j >= 0 && rows[j].depth > depth) j--
    return j >= 0 && rows[j].depth === depth
  }
  if (dir === 'down') return end < rows.length && rows[end].depth === depth
  if (dir === 'in') {
    let j = i - 1
    while (j >= 0 && rows[j].depth > depth) j--
    return j >= 0 && rows[j].depth === depth
  }
  if (dir === 'out') return depth > 0
  return false
}

export function addSibling(rows, id) {
  const rs = clone(rows)
  const i = rs.findIndex(r => r.id === id)
  if (i === -1) return rows
  const end = blockEnd(rs, i)
  rs.splice(end, 0, { id: uid(), label: 'פריט חדש', type: rs[i].type, depth: rs[i].depth })
  return rs
}

export function addChild(rows, id) {
  const rs = clone(rows)
  const i = rs.findIndex(r => r.id === id)
  if (i === -1) return rows
  rs.splice(i + 1, 0, { id: uid(), label: 'פריט חדש', type: 'page', depth: rs[i].depth + 1 })
  return rs
}

export function deleteItem(rows, id) {
  const i = rows.findIndex(r => r.id === id)
  if (i === -1) return { rows, deleted: [] }
  const end = blockEnd(rows, i)
  const deleted = rows.slice(i, end)
  return { rows: [...rows.slice(0, i), ...rows.slice(end)], deleted }
}

export function updateLabel(rows, id, label) {
  return rows.map(r => r.id === id ? { ...r, label } : r)
}

export function updateType(rows, id, type) {
  return rows.map(r => r.id === id ? { ...r, type } : r)
}
