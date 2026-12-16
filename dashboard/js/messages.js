document.addEventListener('DOMContentLoaded', () => {
  const area = document.getElementById('messagesArea');
  const modal = document.getElementById('messageModal');
  const modalBody = document.getElementById('messageModalBody');
  const closeModal = document.getElementById('closeMessageModal');

  if (!area) return;

  function renderState(title, message, type = 'empty', canRetry = false) {
    const state = document.createElement('div');
    state.className = `empty-state ${type}`;
    const heading = document.createElement('h3');
    heading.textContent = title;
    const description = document.createElement('p');
    description.textContent = message;
    state.append(heading, description);
    if (canRetry) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'btn btn-primary';
      retry.textContent = 'إعادة المحاولة';
      retry.addEventListener('click', loadMessages);
      state.appendChild(retry);
    }
    area.replaceChildren(state);
  }

  function showFeedback(message, isError = false) {
    let feedback = area.querySelector('.message-feedback');
    if (!feedback) {
      feedback = document.createElement('div');
      feedback.className = 'message-feedback';
      feedback.setAttribute('role', 'status');
      feedback.setAttribute('aria-live', 'polite');
      area.prepend(feedback);
    }
    feedback.classList.toggle('is-error', isError);
    feedback.textContent = message;
  }

  function createActionButton(label, className, handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.addEventListener('click', handler);
    return button;
  }

  async function updateMessageStatus(row, nextStatus, button) {
    button.disabled = true;
    try {
      const { error } = await window.supabase
        .from('messages')
        .update({ status: nextStatus })
        .eq('id', row.id);
      if (error) throw error;
      await loadMessages();
    } catch (error) {
      showFeedback(getDashboardErrorMessage(error, 'تعذر تحديث حالة الرسالة.'), true);
    } finally {
      button.disabled = false;
    }
  }

  async function deleteMessage(row, button) {
    const sender = String(row.name || row.full_name || row.contact_name || 'هذه الرسالة');
    if (!window.confirm(`هل تريد حذف رسالة ${sender}؟ لا يمكن التراجع عن هذا الإجراء.`)) return;

    button.disabled = true;
    try {
      const { error } = await window.supabase
        .from('messages')
        .delete()
        .eq('id', row.id);
      if (error) throw error;
      await loadMessages();
      showFeedback('تم حذف الرسالة.');
    } catch (error) {
      showFeedback(getDashboardErrorMessage(error, 'تعذر حذف الرسالة.'), true);
    } finally {
      button.disabled = false;
    }
  }

  function showMessageDetails(row) {
    if (!modalBody || !modal) return;
    const details = document.createElement('div');
    details.className = 'message-detail';
    Object.entries(row).forEach(([key, value]) => {
      const line = document.createElement('div');
      line.className = 'kv';
      const label = document.createElement('strong');
      label.textContent = key;
      const content = document.createElement('span');
      content.textContent = value === null || value === undefined ? '' : String(value);
      line.append(label, document.createTextNode(': '), content);
      details.appendChild(line);
    });
    modalBody.replaceChildren(details);
    if (typeof modal.showModal === 'function') {
      modal.showModal();
    } else {
      modal.style.display = 'block';
    }
  }

  function renderMessages(rows) {
    const table = document.createElement('table');
    table.className = 'data-table';

    const header = document.createElement('thead');
    const headerRow = document.createElement('tr');
    ['المرسل', 'التواصل', 'الرسالة', 'الحالة', 'تاريخ الاستلام', 'الإجراءات'].forEach((label) => {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = label;
      headerRow.appendChild(cell);
    });
    header.appendChild(headerRow);
    table.appendChild(header);

    const body = document.createElement('tbody');
    rows.forEach((row) => {
      const tr = document.createElement('tr');
      const name = row.name || row.full_name || row.contact_name || '—';
      const contact = row.phone || row.email || '—';
      const preview = String(row.message || row.description || '').slice(0, 120) || '—';
      const status = row.status || 'new';
      const cells = [
        name,
        contact,
        preview,
        status === 'read' ? 'مقروءة' : 'غير مقروءة',
        row.created_at ? new Date(row.created_at).toLocaleString() : '—'
      ];

      cells.forEach((value) => {
        const cell = document.createElement('td');
        cell.textContent = String(value);
        tr.appendChild(cell);
      });

      const actions = document.createElement('td');
      actions.className = 'message-actions';
      actions.append(
        createActionButton('عرض', 'btn btn-light view-btn', () => showMessageDetails(row)),
        createActionButton(
          status === 'read' ? 'تحديد كغير مقروءة' : 'تحديد كمقروءة',
          'btn btn-light status-btn',
          (event) => updateMessageStatus(row, status === 'read' ? 'new' : 'read', event.currentTarget)
        ),
        createActionButton('حذف', 'btn btn-danger delete-btn', (event) => deleteMessage(row, event.currentTarget))
      );
      tr.appendChild(actions);
      body.appendChild(tr);
    });

    table.appendChild(body);
    area.replaceChildren(table);
  }

  async function loadMessages() {
    renderState('جارٍ تحميل الرسائل...', 'يتم جلب الرسائل من قاعدة البيانات.', 'loading');
    try {
      if (!window.supabase || typeof window.supabase.from !== 'function') {
        throw new Error('Supabase client unavailable');
      }

      const { data, error } = await window.supabase
        .from('messages')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;

      const rows = Array.isArray(data) ? data : [];
      if (!rows.length) {
        renderState('لا توجد رسائل', 'ستظهر الرسائل الواردة هنا عند وصولها.');
        return;
      }
      renderMessages(rows);
    } catch (error) {
      console.error('Unable to load dashboard messages.');
      renderState(
        'تعذر تحميل الرسائل',
        getDashboardErrorMessage(error, 'تحقق من اتصال الإنترنت والصلاحيات ثم حاول مرة أخرى.'),
        'error',
        true
      );
    }
  }

  if (closeModal) {
    closeModal.addEventListener('click', () => {
      if (typeof modal?.close === 'function') modal.close();
      else if (modal) modal.style.display = 'none';
    });
  }

  loadMessages();
});
