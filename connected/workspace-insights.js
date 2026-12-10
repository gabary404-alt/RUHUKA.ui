(function (root) {
  'use strict';
  const el = (tag, text) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function panel(title, summary, figures, bars = []) {
    const section = el('section');
    section.className = 'school-insights';
    const heading = el('h3', title);
    const stats = el('dl');
    stats.className = 'insight-grid';
    for (const [label, number] of figures) {
      const metric = el('div');
      metric.append(el('dt', label), el('dd', number));
      stats.append(metric);
    }
    section.append(heading, el('p', summary), stats);

    if (bars.length) {
      const chart = el('ul');
      chart.className = 'insight-bars';
      for (const [label, value, max, showTotal = true] of bars) {
        const item = el('li');
        const caption = el('span', label);
        const number = el('strong', showTotal ? value + ' / ' + max : String(value));
        const meter = el('meter');
        meter.max = max;
        meter.value = value;
        meter.setAttribute('aria-hidden', 'true');
        item.append(caption, number, meter);
        chart.append(item);
      }
      section.append(chart);
    }
    return section;
  }

  function today(tasks, roles) {
    const has = role => roles.includes(role);
    const total = filter => tasks.filter(filter).reduce((sum, task) => sum + Number(task.count), 0);
    const figures = [['Registers to submit', total(task => task.kind === 'missing_attendance')]];
    const concerns = [];
    if (has('headmaster') || has('discipline_officer')) {
      concerns.push(['Attendance follow-ups', total(task => task.category === 'attendance' && task.action === 'concerns')]);
      concerns.push(['Discipline follow-ups', total(task => task.category === 'discipline' && task.action === 'concerns')]);
    }
    if (has('headmaster') || has('dean')) {
      concerns.push(['Academic follow-ups', total(task => task.category === 'academic' && task.action === 'concerns')]);
    }
    const most = Math.max(1, ...concerns.map(([, value]) => value));
    return panel('Today at a glance', 'Counts apply to the classes and work you can see.', [...figures, ...concerns],
      concerns.some(([, value]) => value > 0) ? concerns.map(([label, value]) => [label, value, most, false]) : []);
  }

  function attendance(rows) {
    if (!rows.length) return null;
    const submitted = rows.filter(row => row.session_id);
    const percentage = Math.round(100 * submitted.length / rows.length);
    const absences = submitted.reduce((sum, row) => sum + Number(row.absent ?? 0), 0);
    return panel('Attendance at a glance', 'The percentage shows classes with submitted registers. Absences come from submitted registers only.',
      [['Registers submitted', percentage + '%'], ['Classes waiting', rows.length - submitted.length], ['Recorded absences', absences]],
      [['Classes submitted', submitted.length, rows.length]]);
  }

  function results(rows) {
    if (!rows.length) return null;
    const recorded = rows.map(row => row.overall).filter(value => value !== null && value !== undefined && value !== '')
      .map(Number).filter(value => Number.isFinite(value) && value >= 0 && value <= 100);
    const average = recorded.length ? (recorded.reduce((sum, value) => sum + value, 0) / recorded.length).toFixed(1) + '%' : 'Not recorded';
    return panel('Results at a glance', 'This summary uses the results shown below. Missing marks are left out of the average.',
      [['Average overall mark', average], ['Overall marks recorded', recorded.length], ['Overall marks missing', rows.length - recorded.length]],
      [['Marks recorded', recorded.length, rows.length]]);
  }

  function discipline(rows) {
    const totals = rows.filter(row => row.official_total != null).map(row => Number(row.official_total))
      .filter(value => Number.isFinite(value) && value >= 0 && value <= 40);
    if (!totals.length) return null;
    const average = (totals.reduce((sum, value) => sum + value, 0) / totals.length).toFixed(1);
    const low = totals.filter(value => value < 20).length;
    return panel('Discipline at a glance', 'This summary uses the official totals shown below.',
      [['Average discipline total', average + ' / 40'], ['Totals recorded', totals.length], ['Below 20 out of 40', low]],
      [['Below 20 out of 40', low, totals.length]]);
  }

  root.schoolInsights = { today, attendance, results, discipline };
})(window);
