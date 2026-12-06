/* Employee Management System - frontend (Bootstrap 5 + Vanilla JS) */

(() => {
    'use strict';

    const API = '/api/v1/employees';
    const MAX_SALARY = 99999999.99;

    const state = {
        employees: [], loaded: false, loading: false, error: null,
        search: '', page: 1, pageSize: 10,
        editingId: null, deleteTarget: null, viewId: null,
        activeReport: 'prefix', reports: {}
    };

    /* ---------- helpers ---------- */

    const $ = (s, r = document) => r.querySelector(s);

    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;',
        '"': '&quot;', "'": '&#39;'
    }[c]));

    const money = new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

    const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

    const parseDate = s => {
        const [y, m, d] = String(s).split('-').map(Number);
        return new Date(y, m - 1, d);
    };

    const fmtDate = s => s
        ? parseDate(s).toLocaleDateString('en-GB', {
            day: '2-digit', month: 'short', year: 'numeric'
        })
        : '–';

    const todayISO = () => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    const initials = n => String(n || '?').trim()
        .split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();

    const monthsSince = s => {
        const a = parseDate(s), n = new Date();
        let m = (n.getFullYear() - a.getFullYear()) * 12
            + n.getMonth() - a.getMonth();

        if (n.getDate() < a.getDate()) m--;

        return Math.max(m, 0);
    };

    const tenure = s => {
        const m = monthsSince(s);
        const y = Math.floor(m / 12);
        const r = m % 12;

        if (!m) return 'Less than a month';

        return [
            y ? plural(y, 'year') : '',
            r ? plural(r, 'month') : ''
        ].filter(Boolean).join(' ');
    };

    const genderClass = g => ({
        male: 'b-male',
        female: 'b-female'
    }[String(g).toLowerCase()] || 'b-other');

    const badge = g =>
        `<span class="badge-x ${genderClass(g)}">${esc(g)}</span>`;

    const getModal = id =>
        bootstrap.Modal.getOrCreateInstance(document.getElementById(id));

    const spinnerBox = text =>
        `<div class="state-box">
            <div class="spinner-border" role="status" aria-hidden="true"></div>
            <p class="mt-3 mb-0">${text}</p>
        </div>`;

    function busy(btn, on, label) {
        if (on) {
            btn.dataset.label = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>${label}`;
        } else {
            if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
            btn.disabled = false;
        }
    }

    function toast(message, type = 'success') {
        const el = document.createElement('div');

        el.className = `toast-x ${type}`;
        el.setAttribute('role', type === 'error' ? 'alert' : 'status');

        el.innerHTML = `
            <i class="bi ${type === 'error'
                ? 'bi-exclamation-octagon-fill'
                : 'bi-check-circle-fill'}" aria-hidden="true"></i>
            <span>${esc(message)}</span>
            <button type="button" aria-label="Dismiss">
                <i class="bi bi-x-lg"></i>
            </button>`;

        const close = () => el.remove();

        el.querySelector('button').addEventListener('click', close);
        $('#toasts').appendChild(el);

        setTimeout(close, type === 'error' ? 7000 : 4000);
    }

    /* ---------- API ---------- */

    class ApiError extends Error {
        constructor(message, status, fields) {
            super(message);
            this.status = status;
            this.fields = fields || {};
        }
    }

    async function api(path = '', options = {}) {
        const headers = { Accept: 'application/json' };

        if (options.body) headers['Content-Type'] = 'application/json';

        let res;

        try {
            res = await fetch(API + path, {
                ...options,
                headers
            });
        } catch {
            throw new ApiError(
                'Can’t reach the server. Check that the application is running, then try again.',
                0
            );
        }

        if (res.status === 204) return null;

        const text = await res.text();
        let data = null;

        if (text) {
            try {
                data = JSON.parse(text);
            } catch {
                /* non-JSON body */
            }
        }

        if (!res.ok) {
            const fallback = {
                400: 'The request wasn’t valid. Check the values and try again.',
                404: 'That record no longer exists.',
                500: 'The server hit an unexpected error. Try again shortly.'
            };

            throw new ApiError(
                (data && data.message) ||
                fallback[res.status] ||
                `Request failed (${res.status}).`,
                res.status,
                data && data.validationErrors
            );
        }

        return data;
    }

    function setStatus(ok) {
        const el = $('#apiStatus');

        el.classList.toggle('ok', ok);
        el.classList.toggle('down', !ok);

        $('#apiStatusText').textContent =
            ok ? 'Server connected' : 'Server unreachable';
    }

    async function loadEmployees({ silent = false } = {}) {
        if (!silent || !state.loaded) {
            state.loading = true;
            state.error = null;
            renderAll();
        }

        try {
            const list = await api();

            state.employees = (list || [])
                .slice()
                .sort((a, b) => a.empNo - b.empNo);

            state.loaded = true;
            state.error = null;
            setStatus(true);

        } catch (e) {
            setStatus(e.status !== 0);

            if (state.loaded) {
                toast(e.message, 'error');
            } else {
                state.error = e.message;
            }
        }

        state.loading = false;
        renderAll();
    }

    /* ---------- statistics ---------- */

    function stats(list) {
        const n = list.length;
        const sal = list.map(e => Number(e.bsalary) || 0);

        const count = k => list.filter(
            e => String(e.gender).toLowerCase() === k
        ).length;

        const male = count('male');
        const female = count('female');

        const buckets = [0, 0, 0, 0];
        let recent = 0;

        list.forEach(e => {
            const m = monthsSince(e.doj);

            buckets[m < 12 ? 0 : m < 36 ? 1 : m < 60 ? 2 : 3]++;

            if (m < 12) recent++;
        });

        return {
            n, male, female,
            other: n - male - female,
            recent,
            buckets,
            avg: n ? sal.reduce((a, b) => a + b, 0) / n : 0,
            min: n ? Math.min(...sal) : 0,
            max: n ? Math.max(...sal) : 0
        };
    }

    /* ---------- dashboard ---------- */

    function renderDashboard() {
        const s = stats(state.employees);
        const ok = state.loaded;
        const pct = x => s.n ? Math.round(x / s.n * 100) : 0;
        const v = x => ok ? x : '–';

        $('#dashAlert').innerHTML = state.error && !ok
            ? `<div class="alert alert-danger d-flex align-items-center gap-3 mb-3" role="alert">
                <i class="bi bi-exclamation-octagon-fill"></i>
                <span class="flex-grow-1">${esc(state.error)}</span>
                <button class="btn btn-sm btn-ghost" data-action="retry">Try again</button>
            </div>`
            : '';

        $('#statTotal').textContent = v(s.n);

        $('#statTotalNote').textContent = ok
            ? `${s.recent} joined in the last 12 months`
            : (state.error ? 'Data unavailable' : 'Loading records');

        $('#statAvg').textContent = v(money.format(s.avg));

        $('#statAvgNote').textContent = ok && s.n
            ? `Lowest ${money.format(s.min)}, highest ${money.format(s.max)}`
            : (ok ? 'No salary data yet' : '');

        $('#statMale').textContent = v(s.male);
        $('#statMalePct').textContent = ok ? `${pct(s.male)}% of employees` : '';

        $('#statFemale').textContent = v(s.female);
        $('#statFemalePct').textContent = ok ? `${pct(s.female)}% of employees` : '';

        const gs = $('#genderSplit');

        if (!ok) {
            gs.innerHTML = '<p class="muted mb-0">–</p>';
        } else if (!s.n) {
            gs.innerHTML = '<p class="muted mb-0">Add employees to see the split.</p>';
        } else {
            const seg = [
                ['Male', s.male, 'seg-m'],
                ['Female', s.female, 'seg-f'],
                ['Other', s.other, 'seg-o']
            ].filter(x => x[1] > 0);

            gs.innerHTML = `
                <div class="split" role="img"
                    aria-label="${seg.map(x => `${x[0]} ${x[1]}`).join(', ')}">
                    ${seg.map(x => `<span class="${x[2]}" style="width:${x[1] / s.n * 100}%"></span>`).join('')}
                </div>
                <ul class="legend">
                    ${seg.map(x => `
                        <li>
                            <i class="${x[2]}"></i>${x[0]}
                            <b>${x[1]} (${pct(x[1])}%)</b>
                        </li>`).join('')}
                </ul>`;
        }

        const labels = [
            'Under 1 year',
            '1 to 3 years',
            '3 to 5 years',
            '5+ years'
        ];

        const top = Math.max(...s.buckets, 1);

        $('#tenureBars').innerHTML = ok && s.n
            ? s.buckets.map((c, i) => `
                <div class="bar-row">
                    <span>${labels[i]}</span>
                    <span class="track">
                        <span class="fill" style="width:${c / top * 100}%"></span>
                    </span>
                    <b>${c}</b>
                </div>`).join('')
            : `<p class="muted mb-0">${ok
                ? 'Add employees to see service length.'
                : '–'}</p>`;

        const recent = state.employees
            .slice()
            .sort((a, b) => b.empNo - a.empNo)
            .slice(0, 5);

        $('#recentList').innerHTML = !ok
            ? `<li class="muted">${state.error
                ? 'Data unavailable.'
                : 'Loading records'}</li>`
            : recent.length
                ? recent.map(e => `
                    <li>
                        <span class="avatar sm">${esc(initials(e.empName))}</span>
                        <span class="meta">
                            <strong>${esc(e.empName)}</strong>
                            <small>No. ${e.empNo}, joined ${fmtDate(e.doj)}</small>
                        </span>
                        <span class="amt">${money.format(Number(e.bsalary))}</span>
                    </li>`).join('')
                : '<li class="muted">No employees yet. Use “Add employee” to create the first record.</li>';
    }

    /* ---------- employees table ---------- */

    function filtered() {
        const q = state.search.trim().toLowerCase();

        if (!q) return state.employees;

        return state.employees.filter(e =>
            [e.empNo, e.empName, e.gender, fmtDate(e.doj)]
                .join(' ')
                .toLowerCase()
                .includes(q)
        );
    }

    const actionBtns = e => `
        <button class="icon-btn" data-act="view" data-id="${e.empNo}"
            aria-label="View ${esc(e.empName)}" title="View">
            <i class="bi bi-eye"></i>
        </button>
        <button class="icon-btn" data-act="edit" data-id="${e.empNo}"
            aria-label="Edit ${esc(e.empName)}" title="Edit">
            <i class="bi bi-pencil-square"></i>
        </button>
        <button class="icon-btn danger" data-act="delete" data-id="${e.empNo}"
            aria-label="Delete ${esc(e.empName)}" title="Delete">
            <i class="bi bi-trash3"></i>
        </button>`;

    const empRow = e => `
        <tr>
            <td>${e.empNo}</td>
            <td>
                <span class="who">
                    <span class="avatar sm" aria-hidden="true">${esc(initials(e.empName))}</span>
                    ${esc(e.empName)}
                </span>
            </td>
            <td>${fmtDate(e.doj)}</td>
            <td>${badge(e.gender)}</td>
            <td class="text-end">${money.format(Number(e.bsalary))}</td>
            <td><div class="actions">${actionBtns(e)}</div></td>
        </tr>`;

    function stateBox(icon, title, text, button, err) {
        return `<div class="state-box${err ? ' err' : ''}">
            <span class="state-icon">
                <i class="bi ${icon}" aria-hidden="true"></i>
            </span>
            <h3>${title}</h3>
            <p>${text}</p>
            ${button || ''}
        </div>`;
    }

    function renderEmployees() {
        const all = state.employees;
        const list = filtered();
        const total = list.length;

        const pages = Math.max(1, Math.ceil(total / state.pageSize));

        state.page = Math.min(state.page, pages);

        const start = (state.page - 1) * state.pageSize;
        const rows = list.slice(start, start + state.pageSize);

        $('#empBody').innerHTML = rows.map(empRow).join('');
        $('#empTable').hidden = !rows.length;

        $('#empCount').textContent = state.loaded
            ? (state.search
                ? `${total} of ${plural(all.length, 'employee')}`
                : plural(all.length, 'employee'))
            : '';

        let box = '';

        if (state.loading && !state.loaded) {
            box = spinnerBox('Loading employees');
        } else if (state.error && !state.loaded) {
            box = stateBox(
                'bi-wifi-off',
                'Couldn’t load employees',
                esc(state.error),
                '<button class="btn btn-emerald" data-action="retry">Try again</button>',
                true
            );
        } else if (!all.length) {
            box = stateBox(
                'bi-people',
                'No employees yet',
                'Add your first employee to start building the directory.',
                '<button class="btn btn-emerald" data-action="add"><i class="bi bi-plus-lg me-2"></i>Add employee</button>'
            );
        } else if (!total) {
            box = stateBox(
                'bi-search',
                'No matching employees',
                `Nothing matches “${esc(state.search)}”. Check the spelling or clear the search.`,
                '<button class="btn btn-ghost" data-action="clear-search">Clear search</button>'
            );
        }

        $('#empState').innerHTML = box;

        const pager = $('#empPager');
        pager.hidden = total <= state.pageSize;

        if (!pager.hidden) {
            pager.innerHTML = `
                <span>Showing ${start + 1} to ${start + rows.length} of ${total}</span>
                <span class="d-flex gap-2">
                    <button class="btn btn-ghost btn-sm"
                        data-page="${state.page - 1}"
                        ${state.page === 1 ? 'disabled' : ''}>
                        <i class="bi bi-chevron-left"></i> Previous
                    </button>
                    <button class="btn btn-ghost btn-sm"
                        data-page="${state.page + 1}"
                        ${state.page === pages ? 'disabled' : ''}>
                        Next <i class="bi bi-chevron-right"></i>
                    </button>
                </span>`;
        }
    }

    function renderAll() {
        renderDashboard();
        renderEmployees();
    }

    /* ---------- add / edit ---------- */

    const FIELDS = ['empName', 'doj', 'gender', 'bsalary'];

    function validate(d) {
        const e = {};
        const s = Number(d.bsalary);

        if (!d.empName) {
            e.empName = 'Enter the employee’s name.';
        } else if (d.empName.length > 100) {
            e.empName = 'Name can’t be longer than 100 characters.';
        } else if (!/^[A-Za-z]+(?: [A-Za-z]+)*$/.test(d.empName)) {
            e.empName = 'Use English letters only, with single spaces between names.';
        }

        if (!d.doj) {
            e.doj = 'Choose the date of joining.';
        } else if (d.doj > todayISO()) {
            e.doj = 'Date of joining can’t be in the future.';
        }

        if (!d.gender) {
            e.gender = 'Select a gender.';
        }

        if (d.bsalary === '' || !isFinite(s)) {
            e.bsalary = 'Enter the basic salary.';
        } else if (s <= 0) {
            e.bsalary = 'Salary must be greater than zero.';
        } else if (s > MAX_SALARY) {
            e.bsalary = 'Salary can’t exceed 99,999,999.99.';
        }

        return e;
    }

    function showErrors(errs) {
        const f = $('#empForm');

        FIELDS.forEach(k => {
            const msg = errs[k];

            if (k === 'gender') {
                const radios = f.querySelectorAll('input[name="gender"]');

                radios.forEach(radio =>
                    radio.classList.toggle('is-invalid', !!msg)
                );

                const feedback = $('#genderFeedback');
                feedback.textContent = msg || '';
                feedback.classList.toggle('d-block', !!msg);

            } else {
                const input = f.elements[k];

                input.classList.toggle('is-invalid', !!msg);

                input.parentElement.querySelector('.invalid-feedback').textContent =
                    msg || '';
            }
        });
    }

    function formAlert(msg) {
        const a = $('#formAlert');
        a.textContent = msg || '';
        a.classList.toggle('d-none', !msg);
    }

    async function openForm(id) {
        const f = $('#empForm');

        f.reset();
        showErrors({});
        formAlert('');

        state.editingId = id || null;

        $('#formTitle').textContent = id
            ? 'Edit employee'
            : 'Add employee';

        $('#formSubmit').textContent = id
            ? 'Save changes'
            : 'Add employee';

        f.doj.max = todayISO();

        if (id) {
            try {
                const e = await api('/' + id);

                f.empName.value = e.empName;
                f.doj.value = e.doj;
                f.bsalary.value = e.bsalary;

                const genderRadio = [
                    ...f.querySelectorAll('input[name="gender"]')
                ].find(radio =>
                    radio.value.toLowerCase() === String(e.gender).toLowerCase()
                );

                if (genderRadio) {
                    genderRadio.checked = true;
                }

            } catch (err) {
                toast(err.message, 'error');

                if (err.status === 404) {
                    loadEmployees({ silent: true });
                }

                return;
            }
        }

        getModal('formModal').show();
    }

    async function submitForm(ev) {
        ev.preventDefault();

        const f = ev.target;

        const d = {
            empName: f.empName.value.trim(),
            doj: f.doj.value,
            gender: f.querySelector('input[name="gender"]:checked')?.value || '',
            bsalary: f.bsalary.value
        };

        const errs = validate(d);

        showErrors(errs);
        formAlert('');

        const first = FIELDS.find(k => errs[k]);

        if (first) {
            if (first === 'gender') {
                f.querySelector('input[name="gender"]').focus();
            } else {
                f.elements[first].focus();
            }

            return;
        }

        const id = state.editingId;
        const btn = $('#formSubmit');

        const body = JSON.stringify({
            empName: d.empName,
            doj: d.doj,
            gender: d.gender,
            bsalary: Math.round(Number(d.bsalary) * 100) / 100
        });

        busy(btn, true, 'Saving');

        try {
            await api(id ? '/' + id : '', {
                method: id ? 'PUT' : 'POST',
                body
            });

            getModal('formModal').hide();

            toast(id ? 'Changes saved' : 'Employee added');

            resetReports();

            await loadEmployees({ silent: true });

        } catch (e) {
            if (e.fields && Object.keys(e.fields).length) {
                showErrors(e.fields);
            } else {
                formAlert(e.message || 'Something went wrong. Try again.');
            }

        } finally {
            busy(btn, false);
        }
    }

    /* ---------- view ---------- */

    async function openView(id) {
        state.viewId = null;

        $('#viewEdit').disabled = true;
        $('#viewBody').innerHTML = spinnerBox('Loading details');

        getModal('viewModal').show();

        try {
            const e = await api('/' + id);

            state.viewId = e.empNo;

            $('#viewBody').innerHTML = `
                <div class="detail-head">
                    <span class="avatar lg">${esc(initials(e.empName))}</span>
                    <div>
                        <h3>${esc(e.empName)}</h3>
                        <span class="muted">Employee no. ${e.empNo}</span>
                    </div>
                </div>

                <dl class="detail-grid">
                    <div>
                        <dt>Date of joining</dt>
                        <dd>${fmtDate(e.doj)}</dd>
                    </div>
                    <div>
                        <dt>Length of service</dt>
                        <dd>${tenure(e.doj)}</dd>
                    </div>
                    <div>
                        <dt>Gender</dt>
                        <dd>${esc(e.gender)}</dd>
                    </div>
                    <div>
                        <dt>Basic salary</dt>
                        <dd>${money.format(Number(e.bsalary))}</dd>
                    </div>
                </dl>`;

            $('#viewEdit').disabled = false;

        } catch (err) {
            $('#viewBody').innerHTML = stateBox(
                'bi-exclamation-octagon',
                'Couldn’t load details',
                esc(err.message),
                '',
                true
            );

            if (err.status === 404) {
                loadEmployees({ silent: true });
            }
        }
    }

    /* ---------- delete ---------- */

    function askDelete(id) {
        const e = state.employees.find(x => x.empNo === Number(id));

        if (!e) return;

        state.deleteTarget = e;

        $('#confirmText').innerHTML = `
            <strong>${esc(e.empName)}</strong> (No. ${e.empNo})
            will be permanently removed. This can’t be undone.`;

        getModal('confirmModal').show();
    }

    async function doDelete() {
        const e = state.deleteTarget;
        const btn = $('#confirmDelete');

        if (!e) return;

        busy(btn, true, 'Deleting');

        try {
            await api('/' + e.empNo, {
                method: 'DELETE'
            });

            state.employees = state.employees.filter(
                x => x.empNo !== e.empNo
            );

            resetReports();

            getModal('confirmModal').hide();

            renderAll();

            toast('Employee deleted');

        } catch (err) {
            getModal('confirmModal').hide();

            toast(err.message, 'error');

            if (err.status === 404) {
                loadEmployees({ silent: true });
            }

        } finally {
            busy(btn, false);
            state.deleteTarget = null;
        }
    }

    /* ---------- reports ---------- */

    const REPORTS = {
        prefix: {
            title: 'Name prefix',
            icon: 'bi-type',
            blurb: 'Employees whose name starts with a letter or prefix',
            label: 'Name starts with',
            input: 'type="text" maxlength="50" placeholder="e.g. R" autocomplete="off"',
            hint: 'Not case sensitive.',
            path: v => `/reports/prefix?letter=${encodeURIComponent(v.trim())}`,
            validate: v => v.trim() ? '' : 'Enter a letter or name prefix.',
            summary: (n, v) =>
                `${plural(n, 'employee')} with a name starting with “${esc(v.trim())}”`
        },

        experience: {
            title: 'Experience',
            icon: 'bi-hourglass-split',
            blurb: 'Employees who joined more than a given number of years ago',
            label: 'Completed years of service',
            input: 'type="number" min="0" step="1" inputmode="numeric" placeholder="e.g. 3"',
            hint: 'Whole years, zero or more.',
            path: v => `/reports/experience?years=${encodeURIComponent(v)}`,
            validate: v =>
                /^\d+$/.test(v.trim())
                    ? ''
                    : 'Enter a whole number of years (0 or more).',
            summary: (n, v) =>
                `${plural(n, 'employee')} who joined more than ${plural(Number(v), 'year')} ago`
        },

        salary: {
            title: 'Minimum salary',
            icon: 'bi-cash-coin',
            blurb: 'Employees earning at or above an amount',
            label: 'Minimum basic salary (₹)',
            input: 'type="number" min="0" step="0.01" inputmode="decimal" placeholder="e.g. 50000"',
            hint: 'Includes employees paid exactly this amount.',
            path: v => `/reports/salary?minSalary=${encodeURIComponent(v)}`,
            validate: v =>
                v.trim() !== '' && isFinite(Number(v)) && Number(v) >= 0
                    ? ''
                    : 'Enter an amount of 0 or more.',
            summary: (n, v) =>
                `${plural(n, 'employee')} earning ${money.format(Number(v))} or more`
        }
    };

    function resetReports() {
        Object.keys(REPORTS).forEach(k => {
            state.reports[k] = {
                value: (state.reports[k] || {}).value || '',
                status: 'idle',
                rows: [],
                query: '',
                error: '',
                seq: 0
            };
        });

        renderReportResults();
    }

    function renderReportForm() {
        const key = state.activeReport;
        const c = REPORTS[key];
        const r = state.reports[key];

        $('#reportTabs').innerHTML = Object.entries(REPORTS)
            .map(([k, x]) => `
                <button type="button" role="tab"
                    id="tab-${k}"
                    class="report-tab${k === key ? ' active' : ''}"
                    aria-selected="${k === key}"
                    aria-controls="reportPanel"
                    data-report="${k}">
                    <i class="bi ${x.icon}" aria-hidden="true"></i>
                    <span>
                        <strong>${x.title}</strong>
                        <small>${x.blurb}</small>
                    </span>
                </button>`).join('');

        $('#reportPanel').setAttribute('aria-labelledby', `tab-${key}`);

        $('#reportFormWrap').innerHTML = `
            <form class="report-form" id="reportForm" novalidate>
                <div class="field">
                    <label class="form-label" for="reportInput">${c.label}</label>
                    <input id="reportInput" class="form-control"
                        ${c.input}
                        value="${esc(r.value)}"
                        aria-describedby="reportHint">
                    <div class="invalid-feedback" id="reportErr"></div>
                    <div class="form-text" id="reportHint">${c.hint}</div>
                </div>
                <button type="submit" class="btn btn-emerald" id="reportGo">
                    <i class="bi bi-play-fill me-1"></i>Generate report
                </button>
            </form>`;

        renderReportResults();
    }

    function renderReportResults() {
        const key = state.activeReport;
        const c = REPORTS[key];
        const r = state.reports[key];
        const box = $('#reportResults');

        if (r.status === 'idle') {
            box.innerHTML = stateBox(
                'bi-file-earmark-bar-graph',
                'No report generated yet',
                'Enter a value above and choose Generate report to list matching employees.'
            );

        } else if (r.status === 'loading') {
            box.innerHTML = spinnerBox('Generating report');

        } else if (r.status === 'error') {
            box.innerHTML = stateBox(
                'bi-exclamation-octagon',
                'Couldn’t generate the report',
                esc(r.error),
                '',
                true
            );

        } else if (!r.rows.length) {
            box.innerHTML = stateBox(
                'bi-emoji-neutral',
                'No employees found',
                `${c.summary(0, r.query)}. Try a different value.`
            );

        } else {
            box.innerHTML = `
                <div class="result-head">
                    <strong>${c.summary(r.rows.length, r.query)}</strong>
                </div>
                <div class="table-responsive mt-2">
                    <table class="table data-table">
                        <thead>
                            <tr>
                                <th scope="col">Emp no</th>
                                <th scope="col">Name</th>
                                <th scope="col">Date of joining</th>
                                <th scope="col">Service</th>
                                <th scope="col">Gender</th>
                                <th scope="col" class="text-end">Basic salary</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${r.rows.map(e => `
                                <tr>
                                    <td>${e.empNo}</td>
                                    <td>
                                        <span class="who">
                                            <span class="avatar sm" aria-hidden="true">${esc(initials(e.empName))}</span>
                                            ${esc(e.empName)}
                                        </span>
                                    </td>
                                    <td>${fmtDate(e.doj)}</td>
                                    <td>${tenure(e.doj)}</td>
                                    <td>${badge(e.gender)}</td>
                                    <td class="text-end">${money.format(Number(e.bsalary))}</td>
                                </tr>`).join('')}
                        </tbody>
                    </table>
                </div>`;
        }
    }

    async function runReport(ev) {
        ev.preventDefault();

        const key = state.activeReport;
        const c = REPORTS[key];
        const r = state.reports[key];
        const input = $('#reportInput');
        const btn = $('#reportGo');

        r.value = input.value;

        const msg = c.validate(r.value);

        input.classList.toggle('is-invalid', !!msg);
        $('#reportErr').textContent = msg;

        if (msg) {
            input.focus();
            return;
        }

        const seq = ++r.seq;

        r.status = 'loading';
        r.query = r.value;

        renderReportResults();
        busy(btn, true, 'Generating');

        try {
            const rows = await api(c.path(r.value));

            if (seq !== r.seq) return;

            r.rows = rows || [];
            r.status = 'done';

        } catch (e) {
            if (seq !== r.seq) return;

            r.status = 'error';
            r.error = e.message;

        } finally {
            busy(btn, false);
        }

        if (state.activeReport === key) {
            renderReportResults();
        }
    }

    /* ---------- navigation ---------- */

    const VIEWS = {
        dashboard: ['Dashboard', 'Live overview of your workforce'],
        employees: ['Employees', 'Add, update and review employee records'],
        reports: ['Reports', 'Search employee records by name, experience or salary']
    };

    function route() {
        const hash = location.hash.replace(/^#\/?/, '');
        const key = VIEWS[hash] ? hash : 'dashboard';

        Object.keys(VIEWS).forEach(k => {
            $('#view-' + k).hidden = k !== key;
        });

        document.querySelectorAll('.side-nav a').forEach(a => {
            if (a.dataset.view === key) {
                a.setAttribute('aria-current', 'page');
            } else {
                a.removeAttribute('aria-current');
            }
        });

        $('#pageTitle').textContent = VIEWS[key][0];
        $('#pageSub').textContent = VIEWS[key][1];

        document.title = `${VIEWS[key][0]} | Employee Management System`;

        toggleNav(false);

        window.scrollTo(0, 0);

        if (key !== 'reports' && state.loaded) {
            loadEmployees({ silent: true });
        }
    }

    function toggleNav(open) {
        $('#sidebar').classList.toggle('open', open);
        $('#scrim').classList.toggle('show', open);
        $('#menuBtn').setAttribute('aria-expanded', String(open));
    }

    /* ---------- events ---------- */

    function bind() {
        document.addEventListener('click', ev => {
            const a = ev.target.closest('[data-action]');

            if (!a) return;

            const act = a.dataset.action;

            if (act === 'add') {
                openForm();
            } else if (act === 'retry') {
                loadEmployees();
            } else if (act === 'clear-search') {
                state.search = '';
                $('#empSearch').value = '';
                state.page = 1;
                renderEmployees();
            }
        });

        $('#empBody').addEventListener('click', ev => {
            const b = ev.target.closest('[data-act]');

            if (!b) return;

            const id = Number(b.dataset.id);

            if (b.dataset.act === 'view') {
                openView(id);
            } else if (b.dataset.act === 'edit') {
                openForm(id);
            } else {
                askDelete(id);
            }
        });

        $('#empPager').addEventListener('click', ev => {
            const b = ev.target.closest('[data-page]');

            if (b && !b.disabled) {
                state.page = Number(b.dataset.page);
                renderEmployees();
            }
        });

        $('#empSearch').addEventListener('input', ev => {
            state.search = ev.target.value;
            state.page = 1;
            renderEmployees();
        });

        $('#empForm').addEventListener('submit', submitForm);

        /* Lecturer requirement: allow only English letters and spaces */
        const nameInput = $('#fName');

        nameInput.addEventListener('input', () => {
            nameInput.value = nameInput.value
                .replace(/[^A-Za-z ]/g, '')
                .replace(/ {2,}/g, ' ');
        });

        $('#empForm').addEventListener('input', ev => {
            if (ev.target.name === 'gender') {
                $('#empForm')
                    .querySelectorAll('input[name="gender"]')
                    .forEach(radio => radio.classList.remove('is-invalid'));

                $('#genderFeedback').textContent = '';
                $('#genderFeedback').classList.remove('d-block');

            } else if (ev.target.classList.contains('is-invalid')) {
                ev.target.classList.remove('is-invalid');

                const feedback = ev.target.parentElement
                    .querySelector('.invalid-feedback');

                if (feedback) feedback.textContent = '';
            }
        });

        $('#formModal').addEventListener(
            'shown.bs.modal',
            () => $('#fName').focus()
        );

        $('#confirmDelete').addEventListener('click', doDelete);

        $('#viewEdit').addEventListener('click', () => {
            const id = state.viewId;
            const el = document.getElementById('viewModal');

            el.addEventListener(
                'hidden.bs.modal',
                () => openForm(id),
                { once: true }
            );

            getModal('viewModal').hide();
        });

        $('#reportTabs').addEventListener('click', ev => {
            const b = ev.target.closest('[data-report]');

            if (b) {
                state.activeReport = b.dataset.report;
                renderReportForm();
            }
        });

        $('#reportFormWrap').addEventListener('submit', runReport);

        $('#reportFormWrap').addEventListener('input', ev => {
            state.reports[state.activeReport].value = ev.target.value;
            ev.target.classList.remove('is-invalid');
        });

        $('#menuBtn').addEventListener('click', () => {
            toggleNav(!$('#sidebar').classList.contains('open'));
        });

        $('#scrim').addEventListener('click', () => toggleNav(false));

        document.addEventListener('keydown', ev => {
            if (ev.key === 'Escape') toggleNav(false);
        });

        window.addEventListener('hashchange', route);
    }

    /* ---------- init ---------- */

    function init() {
        $('#todayLabel').textContent = new Date().toLocaleDateString(
            'en-GB',
            {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric'
            }
        );

        resetReports();
        renderReportForm();
        bind();
        route();
        loadEmployees();
    }

    document.addEventListener('DOMContentLoaded', init);

})();