// 本仓库原创合成练习；不是复制力扣或Hello算法的题解。
export function stableFrequency(ids) {
  const counts = new Map();
  for (const id of ids) {
    if (typeof id !== 'string' || !id.length) throw new Error('ID');
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts].map(([id, count]) => ({ id, count }));
}

// 前置：numbers为有限数字的非递减序列；不为验证前置而扫描整个数组。
export function lowerBound(numbers, target) {
  if (!Number.isFinite(target)) throw new Error('TARGET');
  let left = 0, right = numbers.length;
  while (left < right) {
    const middle = left + Math.floor((right - left) / 2);
    if (numbers[middle] < target) left = middle + 1;
    else right = middle;
  }
  return left;
}

export function stableTopK(items, k) {
  if (!Number.isSafeInteger(k) || k < 0) throw new Error('K');
  if (!k) return [];
  const heap = [];
  // 堆根是已选中的最差项：低分，或同分却更晚出现。
  const worse = (a, b) => a.item.score < b.item.score || (a.item.score === b.item.score && a.index > b.index);
  const down = () => {
    let index = 0;
    while (index * 2 + 1 < heap.length) {
      let child = index * 2 + 1;
      if (child + 1 < heap.length && worse(heap[child + 1], heap[child])) child++;
      if (!worse(heap[child], heap[index])) break;
      [heap[child], heap[index]] = [heap[index], heap[child]]; index = child;
    }
  };
  items.forEach((item, index) => {
    if (typeof item.id !== 'string' || !Number.isFinite(item.score)) throw new Error('ITEM');
    const value = { item, index };
    if (heap.length < k) {
      heap.push(value);
      let child = heap.length - 1;
      while (child > 0) {
        const parent = Math.floor((child - 1) / 2);
        if (!worse(heap[child], heap[parent])) break;
        [heap[child], heap[parent]] = [heap[parent], heap[child]]; child = parent;
      }
    } else if (worse(heap[0], value)) { heap[0] = value; down(); }
  });
  return heap.sort((a, b) => b.item.score - a.item.score || a.index - b.index).map(({ item }) => ({ ...item }));
}

function graph(nodes, edges) {
  if (new Set(nodes).size !== nodes.length || nodes.some(id => typeof id !== 'string' || !id)) throw new Error('NODES');
  const links = new Map(nodes.map(id => [id, new Set()]));
  for (const edge of edges) {
    if (!Array.isArray(edge) || edge.length !== 2 || !links.has(edge[0]) || !links.has(edge[1])) throw new Error('EDGE');
    links.get(edge[0]).add(edge[1]);
  }
  return links;
}

export function breadthLevels(nodes, edges, start) {
  const links = graph(nodes, edges);
  if (!links.has(start)) throw new Error('START');
  const queue = [{ id: start, depth: 0 }], seen = new Set([start]);
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    for (const id of links.get(current.id)) if (!seen.has(id)) {
      seen.add(id); queue.push({ id, depth: current.depth + 1 });
    }
  }
  return queue;
}

export function dependencyCycle(nodes, edges) {
  const links = graph(nodes, edges), done = new Set();
  for (const start of nodes) {
    if (done.has(start)) continue;
    const stack = [{ id: start, iterator: links.get(start).values() }], positions = new Map([[start, 0]]);
    while (stack.length) {
      const frame = stack.at(-1), next = frame.iterator.next();
      if (next.done) { done.add(frame.id); positions.delete(frame.id); stack.pop(); continue; }
      const id = next.value;
      if (positions.has(id)) return [...stack.slice(positions.get(id)).map(value => value.id), id];
      if (!done.has(id)) { positions.set(id, stack.length); stack.push({ id, iterator: links.get(id).values() }); }
    }
  }
  return null;
}

export function selectEvidence(items, budget) {
  if (!Number.isSafeInteger(budget) || budget < 0 || budget > 10000 || items.length > 100) throw new Error('BUDGET');
  if (new Set(items.map(item => item.id)).size !== items.length) throw new Error('DUPLICATE_ID');
  const states = Array.from({ length: budget + 1 }, () => ({ value: 0, tokens: 0, ids: [] }));
  for (const item of items) {
    if (typeof item.id !== 'string' || !item.id || !Number.isSafeInteger(item.tokens) || item.tokens < 0 || !Number.isFinite(item.value) || item.value < 0) throw new Error('ITEM');
    for (let size = budget; size >= item.tokens; size--) {
      const previous = states[size - item.tokens];
      const candidate = { value: previous.value + item.value, tokens: previous.tokens + item.tokens, ids: [...previous.ids, item.id] };
      if (candidate.value > states[size].value) states[size] = candidate; // 相等保留已有解。
    }
  }
  return states[budget];
}
