const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const window = {};
function element() {
  return {
    children: [],
    append(...nodes) { this.children.push(...nodes); },
    setAttribute() {}
  };
}
vm.runInNewContext(fs.readFileSync(require.resolve('../connected/workspace-insights'), 'utf8'), {
  window, document: {createElement: element}
});
const {attendance, today, results, discipline} = window.schoolInsights;

function figures(panel) {
  return Object.fromEntries(panel.children[2].children.map(metric =>
    metric.children.map(node => node.textContent)
  ));
}

test('attendance counts only recorded absences and reports the register submission rate', () => {
  const rows = [{session_id: 's1', absent: 2}, {session_id: null, absent: 11}];
  assert.equal(attendance([]), null);
  assert.deepEqual(figures(attendance(rows)), {
    'Registers submitted': '50%',
    'Classes waiting': 1,
    'Recorded absences': 2
  });
});

test('academic results omit unrecorded marks and keep a genuine zero', () => {
  const rows = [{overall: null}, {overall: 0}, {overall: 80}];
  assert.equal(figures(results(rows))['Average overall mark'], '40.0%');
  assert.equal(figures(results([{overall: null}]))['Average overall mark'], 'Not recorded');
});

test('Today shows follow-up categories appropriate to the active roles', () => {
  const tasks = [
    {action: 'concerns', category: 'academic', count: 3},
    {action: 'concerns', category: 'discipline', count: 2}
  ];
  assert.equal(figures(today(tasks, ['headmaster']))['Academic follow-ups'], 3);
  const officer = figures(today(tasks, ['discipline_officer']));
  assert.equal(officer['Discipline follow-ups'], 2);
  assert.equal(Object.hasOwn(officer, 'Academic follow-ups'), false);
});

test('discipline uses the selected official totals and the existing under-20 follow-up threshold', () => {
  const rows = [{official_total: 19}, {official_total: 20}, {official_total: 40}];
  assert.deepEqual(figures(discipline(rows)), {
    'Average discipline total': '26.3 / 40',
    'Totals recorded': 3,
    'Below 20 out of 40': 1
  });
});
