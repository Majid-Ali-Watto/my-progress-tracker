// Date filter control used by both sections: a preset select, "Last N hours / days / weeks / months"
// inputs and a custom from–to range. Markup: a .date-range element in index.html. Owns no data: it reads
// and writes the given filter object (see defaultDateFilter in format.js) and calls onChange.

/**
 * @param root      the .date-range element
 * @param getFilter returns the filter object to edit (state can replace it, e.g. on Clear filters)
 * @param onChange  called after the filter changed
 * @param highlight mark the select as active when the period isn't `highlight` (e.g. 'all')
 * @returns sync(): refresh the inputs from the filter
 */
export function initDateRange(root, getFilter, onChange, highlight = null) {
  const q = (s) => root.querySelector(s);
  const [period, n, unit, from, to] = ['.range-period', '.range-n', '.range-unit', '.range-from', '.range-to'].map(q);
  let timer;

  function sync() {
    const f = getFilter();
    period.value = f.period;
    n.value = f.n;
    unit.value = f.unit;
    from.value = f.from;
    to.value = f.to;
    from.max = f.to;
    to.min = f.from;
    q('.range-last').hidden = f.period !== 'last';
    q('.range-custom').hidden = f.period !== 'custom';
    if (highlight) period.classList.toggle('active', f.period !== highlight);
  }

  function read() {
    Object.assign(getFilter(), { period: period.value, n: n.value, unit: unit.value, from: from.value, to: to.value });
    sync();
    onChange();
  }

  period.addEventListener('change', () => {
    read();
    if (period.value === 'last') n.focus();
    else if (period.value === 'custom' && !from.value) from.focus();
  });
  n.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(read, 300);
  });
  for (const input of [unit, from, to]) input.addEventListener('change', read);
  sync();
  return sync;
}
