// views-roles.js — Salesman, Production, Accountant workspaces & shared operational views

async function renderRolePage(page, el) {
  // Combined 7-item direct pages
  if (page === 'sales-profile') {
    return renderMultiSection(el, [
      (c) => renderRolePage('sales-notifications', c),
      (c) => renderRolePage('role-profile', c),
    ]);
  }
  if (page === 'prod-runs-exec') {
    return renderMultiSection(el, [
      (c) => renderProductionCRUD(c, true),
      (c) => renderRolePage('prod-issues', c),
    ]);
  }
  if (page === 'prod-materials-inv') {
    return renderMultiSection(el, [
      (c) => renderInventoryView(c),
      (c) => renderStockLedgerView(c),
      (c) => renderRolePage('prod-requests', c),
      (c) => renderRolePage('prod-notifications', c),
    ]);
  }
  if (page === 'acct-sales-gst') {
    return renderMultiSection(el, [
      (c) => renderRolePage('acct-gst', c),
      (c) => renderInvoicesCRUD(c, false),
      (c) => renderRolePage('acct-credit-notes', c),
    ]);
  }
  if (page === 'acct-purchases') {
    return renderPurchasesCRUD(el, false);
  }
  if (page === 'acct-payments-rec') {
    return renderMultiSection(el, [
      (c) => renderRolePage('acct-payments', c),
      (c) => renderRolePage('acct-ageing', c),
    ]);
  }
  if (page === 'acct-inv-val') {
    return renderMultiSection(el, [
      (c) => renderInventoryView(c),
      (c) => renderStockLedgerView(c),
    ]);
  }
  if (page === 'acct-prod-costing') {
    return renderMultiSection(el, [
      (c) => renderExpensesCRUD(c, false),
      (c) => renderRolePage('prod-variance', c),
    ]);
  }
  if (page === 'acct-audit-exports') {
    return renderMultiSection(el, [
      (c) => renderAuditLogView(c),
      (c) => renderExportCenter(c),
    ]);
  }

  // ---------------- SALESMAN WORKSPACE ----------------
  if (page === 'sales-dashboard') {
    const [s, orders, customers] = await Promise.all([
      apiFetch('/audit/summary'),
      apiFetch('/orders'),
      apiFetch('/customers'),
    ]);
    el.innerHTML = `
      ${welcomeBanner('My Sales Workspace', 'Track your daily orders, assigned customers & personal sales targets')}
      <div class="kpi-grid">
        ${kpiCard("Today's Orders", s.todayOrdersCount, `Today value: ${fmtINR(s.todaySalesValue)}`)}
        ${kpiCard('Total Sales Value', fmtINR(s.totalSalesValue), `${s.totalOrders} total orders`)}
        ${kpiCard('Pending / Approved', `${s.pendingOrdersCount} / ${s.approvedOrdersCount}`, 'Awaiting fulfilment')}
        ${kpiCard('Assigned Customers', s.assignedCustomersCount, `${s.dispatchedOrdersCount} dispatched`)}
      </div>
      <div style="margin-bottom:1.25rem;display:flex;gap:0.75rem;flex-wrap:wrap;">
        <button class="btn btn-primary" onclick="loadPage('sales-new-order')">➕ Place New Order</button>
        <button class="btn btn-outline" onclick="loadPage('sales-customers')">👥 View My Customers (${customers.length})</button>
      </div>
      <div class="card">
        <div class="card-header"><h3>My Recent Orders</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead>
          <tbody>
            ${orders.slice(0, 6).map((o) => `<tr>
              <td class="muted">${fmtDate(o.createdAt)}</td>
              <td><strong>${o.customer?.name}</strong></td>
              <td>${fmtINR(o.items.reduce((a, b) => a + Number(b.totalPrice), 0))}</td>
              <td><span class="badge badge-indigo">${o.status}</span></td>
            </tr>`).join('') || '<tr><td colspan="4" class="muted">No orders placed yet.</td></tr>'}
          </tbody>
        </table></div>
      </div>
    `;
    return;
  }

  if (page === 'sales-new-order') {
    const [customers, products] = await Promise.all([apiFetch('/customers'), apiFetch('/products')]);
    const variants = products.flatMap((p) =>
      p.variants.map((v) => ({
        id: v.id,
        name: `${p.name} (${v.packSize}${v.unit?.name || ''})`,
        price: Number(v.sellingPrice),
        gst: Number(v.gstPercent),
      }))
    );

    el.innerHTML = `
      <div class="card" style="max-width:720px;">
        <div class="card-header"><h3>Mobile-Friendly Order Entry</h3></div>
        <form id="salesOrderForm">
          <div class="field">
            <label>Select Customer</label>
            <select id="soCust" required>
              ${customers.map((c) => `<option value="${c.id}">${c.name} — ${c.state} (${c.type})</option>`).join('')}
            </select>
          </div>
          <div id="soLines"></div>
          <button type="button" id="addLineBtn" class="btn btn-outline btn-sm" style="margin-bottom:1rem;">+ Add Another Product</button>
          <div class="card" style="background:var(--surface-alt);margin-bottom:1rem;">
            <div style="display:flex;justify-content:space-between;"><span>Estimated Subtotal:</span><strong id="soSub">₹0.00</strong></div>
            <div style="display:flex;justify-content:space-between;"><span>Estimated GST:</span><strong id="soTax">₹0.00</strong></div>
            <div style="display:flex;justify-content:space-between;font-size:1.1rem;margin-top:0.35rem;"><span>Estimated Total:</span><strong id="soTot">₹0.00</strong></div>
          </div>
          <button type="submit" class="btn btn-primary btn-full">Submit Order for Approval</button>
        </form>
      </div>
    `;

    const linesEl = $('soLines');
    function addLine() {
      const row = document.createElement('div');
      row.className = 'form-row';
      row.style.marginBottom = '0.75rem';
      row.innerHTML = `
        <div class="field" style="margin:0;"><label>Product</label><select class="so-var">${variants.map((v) => `<option value="${v.id}" data-price="${v.price}" data-gst="${v.gst}">${v.name} — ${fmtINR(v.price)}</option>`).join('')}</select></div>
        <div class="field" style="margin:0;"><label>Quantity</label><input type="number" class="so-qty" min="1" value="5" required /></div>
      `;
      linesEl.appendChild(row);
      row.querySelectorAll('select,input').forEach((inp) => inp.addEventListener('input', recalc));
      recalc();
    }
    function recalc() {
      let sub = 0;
      let tax = 0;
      linesEl.querySelectorAll('.form-row').forEach((r) => {
        const opt = r.querySelector('.so-var').selectedOptions[0];
        const qty = Number(r.querySelector('.so-qty').value || 0);
        const price = Number(opt?.dataset.price || 0);
        const gst = Number(opt?.dataset.gst || 0);
        const line = price * qty;
        sub += line;
        tax += line * (gst / 100);
      });
      $('soSub').textContent = fmtINR(sub);
      $('soTax').textContent = fmtINR(tax);
      $('soTot').textContent = fmtINR(sub + tax);
    }
    addLine();
    $('addLineBtn').addEventListener('click', addLine);
    $('salesOrderForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const items = Array.from(linesEl.querySelectorAll('.form-row')).map((r) => ({
        productVariantId: r.querySelector('.so-var').value,
        quantity: Number(r.querySelector('.so-qty').value),
      }));
      try {
        await apiFetch('/orders', {
          method: 'POST',
          body: JSON.stringify({ customerId: $('soCust').value, items }),
        });
        toast('Order submitted to Admin for approval');
        loadPage('sales-orders');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    return;
  }

  if (page === 'sales-orders' || page === 'sales-history') {
    const orders = await apiFetch('/orders');
    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>${page === 'sales-history' ? 'Sales History' : 'My Submitted Orders'} (${orders.length})</h3>
          <button class="btn btn-sm btn-primary" onclick="loadPage('sales-new-order')">+ New Order</button>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th></tr></thead>
          <tbody>
            ${orders.map((o) => `<tr>
              <td class="muted">${fmtDate(o.createdAt)}</td>
              <td><strong>${o.customer?.name}</strong></td>
              <td>${o.items.map((i) => `${i.productVariant?.product?.name} × ${i.quantity}`).join(', ')}</td>
              <td><strong>${fmtINR(o.items.reduce((a, b) => a + Number(b.totalPrice), 0))}</strong></td>
              <td><span class="badge badge-indigo">${o.status}</span></td>
            </tr>`).join('') || '<tr><td colspan="5" class="muted">No orders yet.</td></tr>'}
          </tbody>
        </table></div>
      </div>
    `;
    return;
  }

  if (page === 'sales-customers') {
    const customers = await apiFetch('/customers');
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>My Assigned Customers (${customers.length})</h3></div>
        <div class="field"><input id="custSearch" placeholder="Search customer by name or state..." /></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Name</th><th>Type</th><th>State</th><th>Contact</th><th>Orders</th></tr></thead>
          <tbody id="custRows">
            ${customers.map((c) => `<tr><td><strong>${c.name}</strong></td><td><span class="badge">${c.type}</span></td><td>${c.state}</td><td>${c.contactInfo}</td><td>${c.orders?.length || 0}</td></tr>`).join('')}
          </tbody>
        </table></div>
      </div>
    `;
    $('custSearch').addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase();
      Array.from($('custRows').querySelectorAll('tr')).forEach((tr) => {
        tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
      });
    });
    return;
  }

  if (page === 'sales-catalogue') return renderProductsCRUD(el, false);

  if (page === 'sales-performance') {
    const [s, orders] = await Promise.all([apiFetch('/audit/summary'), apiFetch('/orders')]);
    const byCust = {};
    for (const o of orders) {
      const name = o.customer?.name || 'Customer';
      byCust[name] = (byCust[name] || 0) + o.items.reduce((a, b) => a + Number(b.totalPrice), 0);
    }
    const maxVal = Math.max(1, ...Object.values(byCust));
    el.innerHTML = `
      <div class="kpi-grid">
        ${kpiCard('My Total Sales', fmtINR(s.totalSalesValue), `${s.totalOrders} orders`)}
        ${kpiCard('Approval Rate', s.totalOrders ? `${(((s.approvedOrdersCount + s.dispatchedOrdersCount) / s.totalOrders) * 100).toFixed(0)}%` : '0%', 'Approved + Dispatched')}
      </div>
      <div class="card">
        <div class="card-header"><h3>Customer-Wise Sales Contribution</h3></div>
        ${Object.entries(byCust).map(([name, val]) => barRow(name, fmtINR(val), (val / maxVal) * 100, 'green')).join('') || '<p class="muted">No sales yet.</p>'}
      </div>
    `;
    return;
  }

  if (page === 'sales-notifications' || page === 'prod-notifications') {
    const notes = await apiFetch('/auth/notifications');
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Notifications (${notes.length})</h3></div>
        ${notes.map((n) => `<div class="bar-row" style="padding:0.75rem;border:1px solid var(--border);border-radius:8px;">
          <div style="display:flex;justify-content:space-between;"><strong>${n.title}</strong><span class="muted">${fmtDate(n.createdAt)}</span></div>
          <p class="muted" style="margin-top:0.25rem;">${n.message}</p>
        </div>`).join('') || '<p class="muted">No notifications.</p>'}
      </div>
    `;
    return;
  }

  // ---------------- PRODUCTION WORKSPACE ----------------
  if (page === 'prod-dashboard') {
    const [s, inv, runs] = await Promise.all([
      apiFetch('/audit/summary'),
      apiFetch('/inventory/summary'),
      apiFetch('/production'),
    ]);
    el.innerHTML = `
      ${welcomeBanner('Manufacturing Workspace', 'Tablet-ready batch execution, BOM recipes, material issues & yield')}
      <div class="kpi-grid">
        ${kpiCard('Runs In Progress', s.inProgressCount, `${s.completedCount} completed`)}
        ${kpiCard('Good Packets Produced', s.goodPackets, `Planned: ${s.plannedOutput}`)}
        ${kpiCard('Production Yield', `${s.yieldPct.toFixed(1)}%`, `Damaged: ${s.damagedPackets} pkts`)}
        ${kpiCard('Low-Stock Materials', inv.lowStock.length, `${s.bomsCount} active BOM recipes`)}
      </div>
      <div class="card">
        <div class="card-header">
          <h3>Active &amp; Recent Production Runs</h3>
          <button class="btn btn-sm btn-primary" onclick="loadPage('prod-runs')">+ Start Run</button>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Product</th><th>Batch</th><th>Planned</th><th>Actual Output</th><th>Status</th></tr></thead>
          <tbody>
            ${runs.slice(0, 6).map((r) => `<tr>
              <td><strong>${r.productVariant?.product?.name}</strong></td>
              <td>${r.batchSize}</td>
              <td>${r.plannedOutput}</td>
              <td>${r.actualOutput ? `${r.actualOutput.goodPackets} good` : '-'}</td>
              <td><span class="badge ${r.actualOutput ? 'badge-green' : 'badge-amber'}">${r.actualOutput ? 'Completed' : 'In Progress'}</span></td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </div>
    `;
    return;
  }

  if (page === 'prod-planning' || page === 'prod-runs' || page === 'prod-output' || page === 'prod-history') {
    return renderProductionCRUD(el, true);
  }

  if (page === 'prod-bom') {
    const boms = await apiFetch('/production/boms');
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Bill of Materials (BOM &amp; Recipes)</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Product</th><th>Version</th><th>Batch Size</th><th>Expected Output</th><th>Recipe Materials</th></tr></thead>
          <tbody>
            ${boms.map((b) => `<tr>
              <td><strong>${b.productVariant?.product?.name}</strong></td>
              <td>v${b.version}</td>
              <td>${b.batchSize}</td>
              <td>${b.expectedOutput} pkts</td>
              <td>${b.items.map((i) => `<span class="badge">${i.materialType}: ${i.materialId} (${i.quantity} ${i.unit?.name})</span>`).join(' ')}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </div>
    `;
    return;
  }

  if (page === 'prod-materials') return renderInventoryView(el);

  if (page === 'prod-issues') {
    const [runs, units] = await Promise.all([apiFetch('/production'), apiFetch('/products/units')]);
    el.innerHTML = `
      <div class="card" style="max-width:680px;">
        <div class="card-header"><h3>Issue Raw / Packaging Material to Batch</h3></div>
        <form id="issueForm">
          <div class="form-row">
            <div class="field"><label>Production Run</label><select id="issRun">${runs.map((r) => `<option value="${r.id}">${r.productVariant?.product?.name} (Batch ${r.batchSize})</option>`).join('')}</select></div>
            <div class="field"><label>Material Type</label><select id="issType"><option value="RAW">RAW</option><option value="PACKAGING">PACKAGING</option></select></div>
            <div class="field"><label>Material Code / Name</label><input id="issMat" required placeholder="Raw-TUR-ORG-01" /></div>
            <div class="field"><label>Quantity</label><input id="issQty" type="number" step="0.1" required value="25" /></div>
            <div class="field"><label>Unit</label><select id="issUnit">${units.map((u) => `<option value="${u.id}">${u.name}</option>`).join('')}</select></div>
          </div>
          <button type="submit" class="btn btn-primary">Record Material Issue (Updates Stock Ledger)</button>
        </form>
      </div>
    `;
    $('issueForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch(`/production/${$('issRun').value}/issue`, {
          method: 'POST',
          body: JSON.stringify({
            materialType: $('issType').value,
            materialId: $('issMat').value,
            quantity: Number($('issQty').value),
            unitId: $('issUnit').value,
          }),
        });
        toast('Material issue recorded in central ledger');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    return;
  }

  if (page === 'prod-wastage' || page === 'prod-variance') {
    const runs = await apiFetch('/production');
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Production Wastage &amp; Yield Variance</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Product</th><th>Planned</th><th>Good</th><th>Damaged Pkts</th><th>Pkg Damaged</th><th>Yield %</th></tr></thead>
          <tbody>
            ${runs.map((r) => {
              const good = r.actualOutput ? Number(r.actualOutput.goodPackets) : 0;
              const dmg = r.actualOutput ? Number(r.actualOutput.damagedPackets) : 0;
              const pkg = r.actualOutput ? Number(r.actualOutput.packagingDamaged) : 0;
              const y = Number(r.plannedOutput) > 0 ? ((good / Number(r.plannedOutput)) * 100).toFixed(1) : '0.0';
              return `<tr>
                <td><strong>${r.productVariant?.product?.name}</strong></td>
                <td>${r.plannedOutput}</td>
                <td>${good}</td>
                <td><span class="badge badge-amber">${dmg}</span></td>
                <td>${pkg}</td>
                <td><strong>${y}%</strong></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div>
      </div>
    `;
    return;
  }

  if (page === 'prod-requests') {
    el.innerHTML = `
      <div class="card" style="max-width:560px;">
        <div class="card-header"><h3>Request Additional Materials from Admin</h3></div>
        <form id="reqMatForm">
          <div class="field"><label>Material Name / Code</label><input id="rmName" required placeholder="Raw-TUR-ORG-01" /></div>
          <div class="field"><label>Required Quantity</label><input id="rmQty" type="number" required value="100" /></div>
          <div class="field"><label>Notes</label><input id="rmNotes" placeholder="Urgent for next shift batch" /></div>
          <button type="submit" class="btn btn-primary">Send Request to Admin</button>
        </form>
      </div>
    `;
    $('reqMatForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/production/material-request', {
          method: 'POST',
          body: JSON.stringify({
            materialName: $('rmName').value,
            quantity: Number($('rmQty').value),
            notes: $('rmNotes').value,
          }),
        });
        toast('Material request sent to Admin & Owner');
        $('reqMatForm').reset();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    return;
  }

  // ---------------- ACCOUNTANT WORKSPACE ----------------
  if (page === 'acct-overview') {
    const [s, invSum, a] = await Promise.all([
      apiFetch('/audit/summary'),
      apiFetch('/inventory/summary'),
      apiFetch('/audit/analytics'),
    ]);
    el.innerHTML = `
      ${welcomeBanner('Finance, GST & Audit Workspace', 'Read-only financial registers, tax compliance & audit exports')}
      <div class="kpi-grid">
        ${kpiCard('Taxable Sales', fmtINR(s.totalTaxable), `${s.invoicesCount} posted invoices`)}
        ${kpiCard('CGST Collected', fmtINR(s.totalCgst), 'Intra-state central tax')}
        ${kpiCard('SGST Collected', fmtINR(s.totalSgst), 'Intra-state state tax')}
        ${kpiCard('IGST Collected', fmtINR(s.totalIgst), 'Inter-state tax')}
        ${kpiCard('Total Purchases', fmtINR(s.totalPurchases), 'Input register')}
        ${kpiCard('Total Collections', fmtINR(s.totalCollected), `Outstanding: ${fmtINR(s.outstandingBalance)}`)}
        ${kpiCard('Production Expenses', fmtINR(s.totalExpenses), 'Recorded factory costs')}
        ${kpiCard('Inventory Valuation', fmtINR(invSum.totalValuation), `${a.ageing.length} open receivables`)}
      </div>
    `;
    return;
  }

  if (page === 'acct-sales-register' || page === 'acct-invoices') return renderInvoicesCRUD(el, false, page);

  if (page === 'acct-gst') {
    const invoices = await apiFetch('/invoices');
    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>GST Tax Summary Register</h3>
          <button class="btn btn-sm btn-outline" onclick="exportTableCSV('gst-report.csv', this.closest('.card').querySelector('table'))">⬇ Export CSV</button>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Invoice #</th><th>Customer</th><th>GSTIN</th><th>State</th><th>Taxable</th><th>CGST</th><th>SGST</th><th>IGST</th><th>Total</th></tr></thead>
          <tbody>
            ${invoices.map((i) => `<tr>
              <td><strong>${i.invoiceNumber}</strong></td>
              <td>${i.salesOrder?.customer?.name || '-'}</td>
              <td><code>${i.salesOrder?.customer?.gstin || 'UNREG'}</code></td>
              <td>${i.salesOrder?.customer?.state || '-'}</td>
              <td>${fmtINR(i.totalTaxableAmount)}</td>
              <td>${fmtINR(i.cgstAmount)}</td>
              <td>${fmtINR(i.sgstAmount)}</td>
              <td>${fmtINR(i.igstAmount)}</td>
              <td><strong>${fmtINR(i.totalAmount)}</strong></td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </div>
    `;
    return;
  }

  if (page === 'acct-purchase-register') return renderPurchasesCRUD(el, false);

  if (page === 'acct-credit-notes') {
    const [notes, invoices] = await Promise.all([apiFetch('/invoices/credit-notes'), apiFetch('/invoices')]);
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Issue Controlled Credit Note</h3></div>
        <form id="cnForm">
          <div class="form-row">
            <div class="field"><label>Invoice</label><select id="cnInv">${invoices.map((i) => `<option value="${i.id}">${i.invoiceNumber} (${fmtINR(i.totalAmount)})</option>`).join('')}</select></div>
            <div class="field"><label>Amount (₹)</label><input id="cnAmt" type="number" step="0.01" required /></div>
            <div class="field"><label>Reason</label><input id="cnReason" required placeholder="Damaged goods return" /></div>
          </div>
          <button type="submit" class="btn btn-primary">Issue Credit Note</button>
        </form>
      </div>
      <div class="card">
        <div class="card-header"><h3>Credit Notes (${notes.length})</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Credit Note #</th><th>Invoice #</th><th>Customer</th><th>Amount</th><th>Reason</th></tr></thead>
          <tbody>
            ${notes.map((n) => `<tr><td><strong>${n.creditNoteNumber}</strong></td><td>${n.invoice?.invoiceNumber}</td><td>${n.invoice?.salesOrder?.customer?.name || '-'}</td><td>${fmtINR(n.amount)}</td><td>${n.reason || '-'}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No credit notes issued.</td></tr>'}
          </tbody>
        </table></div>
      </div>
    `;
    $('cnForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch(`/invoices/${$('cnInv').value}/credit-notes`, {
          method: 'POST',
          body: JSON.stringify({ amount: Number($('cnAmt').value), reason: $('cnReason').value }),
        });
        toast('Credit note issued');
        loadPage('acct-credit-notes');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    return;
  }

  if (page === 'acct-payments') {
    const invoices = await apiFetch('/invoices');
    const payments = invoices.flatMap((i) => i.payments.map((p) => ({ ...p, invoiceNumber: i.invoiceNumber, customer: i.salesOrder?.customer?.name })));
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Payment Register (${payments.length})</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Invoice #</th><th>Customer</th><th>Method</th><th>Reference</th><th>Amount</th></tr></thead>
          <tbody>${payments.map((p) => `<tr><td class="muted">${fmtDate(p.paymentDate)}</td><td><strong>${p.invoiceNumber}</strong></td><td>${p.customer || '-'}</td><td><span class="badge">${p.method}</span></td><td><code>${p.reference || '-'}</code></td><td><strong>${fmtINR(p.amount)}</strong></td></tr>`).join('')}</tbody>
        </table></div>
      </div>
    `;
    return;
  }

  if (page === 'acct-outstanding' || page === 'acct-ageing') {
    const a = await apiFetch('/audit/analytics');
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Customer Outstanding &amp; Receivables Ageing</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Invoice #</th><th>Customer</th><th>Invoice Total</th><th>Paid</th><th>Balance Due</th><th>Days Old</th><th>Bucket</th></tr></thead>
          <tbody>${a.ageing.map((r) => `<tr><td><strong>${r.invoiceNumber}</strong></td><td>${r.customerName}</td><td>${fmtINR(r.totalAmount)}</td><td>${fmtINR(r.paid)}</td><td><strong>${fmtINR(r.balance)}</strong></td><td>${r.daysOld}d</td><td><span class="badge badge-amber">${r.bucket}</span></td></tr>`).join('') || '<tr><td colspan="7" class="muted">Zero outstanding receivables.</td></tr>'}</tbody>
        </table></div>
      </div>
    `;
    return;
  }

  if (page === 'acct-valuation') return renderInventoryView(el);
  if (page === 'acct-ledger') return renderStockLedgerView(el);
  if (page === 'acct-prod-cost') return renderExpensesCRUD(el, false);
  if (page === 'acct-prod-variance') return renderRolePage('prod-variance', el);
  if (page === 'acct-audit') return renderAuditLogView(el);
  if (page === 'acct-exports') return renderExportCenter(el);

  if (page === 'role-profile') {
    el.innerHTML = `
      <div class="card" style="max-width:520px;">
        <div class="card-header"><h3>My Profile</h3></div>
        <p><strong>Name:</strong> ${state.user.name}</p>
        <p><strong>Email:</strong> ${state.user.email}</p>
        <p><strong>Assigned Role:</strong> <span class="badge badge-indigo">${state.user.role?.name}</span></p>
      </div>
    `;
  }
}

// ---------------- SHARED HELPER COMPONENTS & VIEWS ----------------
function kpiCard(label, value, sub = '', color = '') {
  return `<div class="kpi-card"><div class="kpi-label">${label}</div><div class="kpi-value" ${color ? `style="color:${color}"` : ''}>${value}</div><div class="kpi-sub">${sub}</div></div>`;
}
function welcomeBanner(title, sub) {
  return `<div class="welcome-banner"><div><h3>${title}</h3><p class="muted">${sub}</p></div><span class="badge badge-indigo">${state.user?.role?.name}</span></div>`;
}
function barRow(label, valueText, pct, variant = '') {
  return `<div class="bar-row"><div class="bar-label"><span>${label}</span><span>${valueText}</span></div><div class="bar-track"><div class="bar-fill ${variant}" style="width:${Math.max(2, Math.min(100, pct))}%"></div></div></div>`;
}

async function renderOrdersCRUD(el, canWrite) {
  const [orders, customers, products] = await Promise.all([apiFetch('/orders'), apiFetch('/customers'), apiFetch('/products')]);
  const variants = products.flatMap((p) => p.variants.map((v) => ({ id: v.id, label: `${p.name} (${v.packSize}${v.unit?.name || ''}) — ${fmtINR(v.sellingPrice)}` })));
  el.innerHTML = `
    ${canWrite ? `<div class="card"><div class="card-header"><h3>Create Sales Order</h3></div>
      <form id="newOrderForm"><div class="form-row">
        <div class="field"><label>Customer</label><select id="orderCustomer">${customers.map((c) => `<option value="${c.id}">${c.name}</option>`).join('')}</select></div>
        <div class="field"><label>Product</label><select id="orderVariant">${variants.map((v) => `<option value="${v.id}">${v.label}</option>`).join('')}</select></div>
        <div class="field"><label>Qty</label><input type="number" id="orderQty" min="1" value="10" required /></div>
      </div><button type="submit" class="btn btn-primary">+ Create Sales Order</button></form></div>` : ''}
    <div class="card"><div class="card-header"><h3>All Sales Orders (${orders.length})</h3></div>
      <div class="table-wrap"><table><thead><tr><th>Date</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        ${orders.map((o) => `<tr>
          <td class="muted">${fmtDate(o.createdAt)}</td><td><strong>${o.customer?.name}</strong></td>
          <td>${o.items.map((i) => `${i.productVariant?.product?.name} × ${i.quantity}`).join(', ')}</td>
          <td><strong>${fmtINR(o.items.reduce((s, i) => s + Number(i.totalPrice), 0))}</strong></td>
          <td><span class="badge badge-indigo">${o.status}</span></td>
          <td>${canWrite && o.status === 'SUBMITTED' ? `<button class="btn btn-sm btn-success" data-approve="${o.id}">Approve</button> ` : ''}${canWrite && !o.invoice && o.status !== 'REJECTED' ? `<button class="btn btn-sm btn-primary" data-geninv="${o.id}">Generate Invoice</button>` : (o.invoice?.invoiceNumber || '-')}</td>
        </tr>`).join('')}
      </tbody></table></div></div>
  `;
  if (canWrite) {
    $('newOrderForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiFetch('/orders', { method: 'POST', body: JSON.stringify({ customerId: $('orderCustomer').value, items: [{ productVariantId: $('orderVariant').value, quantity: Number($('orderQty').value) }] }) });
      toast('Sales order created');
      loadPage(state.page);
    });
    bindOrderActionButtons(el, state.page);
  }
}

async function renderInvoicesCRUD(el, canWrite) {
  const invoices = await apiFetch('/invoices');
  el.innerHTML = `<div class="card"><div class="card-header"><h3>Tax Invoices (${invoices.length})</h3><button class="btn btn-sm btn-outline" onclick="exportTableCSV('invoices.csv', this.closest('.card').querySelector('table'))">⬇ Export CSV</button></div>
    <div class="table-wrap"><table><thead><tr><th>Invoice #</th><th>Customer</th><th>Taxable</th><th>GST</th><th>Total</th><th>Paid</th><th>Status / Actions</th></tr></thead><tbody>
      ${invoices.map((inv) => {
        const paid = inv.payments.reduce((s, p) => s + Number(p.amount), 0);
        const gst = Number(inv.cgstAmount) + Number(inv.sgstAmount) + Number(inv.igstAmount);
        return `<tr>
          <td><strong>${inv.invoiceNumber}</strong><div class="muted">${fmtDate(inv.invoiceDate)}</div></td>
          <td>${inv.salesOrder?.customer?.name || '-'}</td><td>${fmtINR(inv.totalTaxableAmount)}</td><td>${fmtINR(gst)}</td><td><strong>${fmtINR(inv.totalAmount)}</strong></td>
          <td><span class="badge ${paid >= Number(inv.totalAmount) ? 'badge-green' : 'badge-amber'}">${fmtINR(paid)}</span></td>
          <td>${canWrite ? `<button class="btn btn-sm btn-outline" data-pay="${inv.id}">+ Payment</button> ${inv.dispatches.length ? '<span class="badge badge-blue">Dispatched</span>' : `<button class="btn btn-sm btn-success" data-dispatch="${inv.id}">Dispatch</button>`}` : (inv.dispatches.length ? '<span class="badge badge-blue">Dispatched</span>' : '<span class="badge">Posted</span>')}</td>
        </tr>`;
      }).join('')}
    </tbody></table></div></div>`;
  if (canWrite) {
    el.querySelectorAll('[data-pay]').forEach((btn) => btn.addEventListener('click', () => {
      openModal('Record Payment', `<form id="payForm"><div class="field"><label>Amount</label><input id="payAmt" type="number" step="0.01" required /></div><div class="field"><label>Method</label><select id="payMethod"><option>UPI</option><option>NEFT</option><option>Cash</option></select></div><div class="field"><label>Reference</label><input id="payRef" /></div><button class="btn btn-primary btn-full">Save</button></form>`, () => {
        $('payForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          await apiFetch(`/invoices/${btn.dataset.pay}/payments`, { method: 'POST', body: JSON.stringify({ amount: Number($('payAmt').value), method: $('payMethod').value, reference: $('payRef').value }) });
          closeModal(); toast('Payment recorded'); loadPage(state.page);
        });
      });
    }));
    el.querySelectorAll('[data-dispatch]').forEach((btn) => btn.addEventListener('click', async () => {
      await apiFetch(`/invoices/${btn.dataset.dispatch}/dispatch`, { method: 'POST', body: JSON.stringify({ quantity: 1 }) });
      toast('Dispatch recorded'); loadPage(state.page);
    }));
  }
}

async function renderProductsCRUD(el, canWrite) {
  const [products, units] = await Promise.all([apiFetch('/products'), apiFetch('/products/units')]);
  el.innerHTML = `
    ${canWrite ? `<div class="card"><div class="card-header"><h3>Add Product</h3></div><form id="prodForm"><div class="form-row">
      <div class="field"><label>Name</label><input id="pName" required /></div><div class="field"><label>Category</label><input id="pCat" required /></div>
      <div class="field"><label>SKU</label><input id="pSku" required /></div><div class="field"><label>HSN</label><input id="pHsn" /></div>
      <div class="field"><label>Pack Size</label><input id="pPack" type="number" value="250" required /></div><div class="field"><label>Unit</label><select id="pUnit">${units.map((u) => `<option value="${u.id}">${u.name}</option>`).join('')}</select></div>
      <div class="field"><label>Price (₹)</label><input id="pPrice" type="number" value="200" required /></div><div class="field"><label>GST %</label><input id="pGst" type="number" value="5" required /></div>
    </div><button class="btn btn-primary">+ Add Product</button></form></div>` : ''}
    <div class="card"><div class="card-header"><h3>Product Catalogue (${products.length})</h3></div>
      <div class="table-wrap"><table><thead><tr><th>Product</th><th>SKU</th><th>Category</th><th>HSN</th><th>Variants</th></tr></thead><tbody>
        ${products.map((p) => `<tr><td><strong>${p.name}</strong></td><td><code>${p.sku}</code></td><td>${p.category}</td><td>${p.hsnCode || '-'}</td><td>${p.variants.map((v) => `<span class="badge badge-indigo">${v.packSize}${v.unit?.name} · ${fmtINR(v.sellingPrice)} (${v.gstPercent}% GST)</span>`).join(' ')}</td></tr>`).join('')}
      </tbody></table></div></div>`;
  if (canWrite) {
    $('prodForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiFetch('/products', { method: 'POST', body: JSON.stringify({ name: $('pName').value, category: $('pCat').value, sku: $('pSku').value, hsnCode: $('pHsn').value, packSize: Number($('pPack').value), unitId: $('pUnit').value, sellingPrice: Number($('pPrice').value), gstPercent: Number($('pGst').value) }) });
      toast('Product added'); loadPage(state.page);
    });
  }
}

async function renderCustomersSuppliersCRUD(el) {
  const [customers, suppliers] = await Promise.all([apiFetch('/customers'), apiFetch('/suppliers')]);
  el.innerHTML = `<div class="grid-2">
    <div class="card"><div class="card-header"><h3>Add Customer</h3></div><form id="custForm">
      <div class="form-row"><div class="field"><label>Name</label><input id="cName" required /></div><div class="field"><label>Type</label><select id="cType"><option>RETAILER</option><option>DISTRIBUTOR</option></select></div><div class="field"><label>State</label><input id="cState" value="Karnataka" required /></div><div class="field"><label>GSTIN</label><input id="cGstin" /></div></div>
      <div class="field"><label>Contact</label><input id="cContact" required /></div><div class="field"><label>Address</label><input id="cAddr" required /></div>
      <button class="btn btn-primary">+ Save Customer</button></form></div>
    <div class="card"><div class="card-header"><h3>Add Supplier</h3></div><form id="supForm">
      <div class="field"><label>Name</label><input id="sName" required /></div><div class="field"><label>Contact</label><input id="sContact" required /></div>
      <button class="btn btn-primary">+ Save Supplier</button></form><hr style="margin:1rem 0;border:none;border-top:1px solid var(--border)"><h4>Suppliers (${suppliers.length})</h4><ul>${suppliers.map((s) => `<li><strong>${s.name}</strong> — ${s.contactInfo}</li>`).join('')}</ul></div>
  </div>
  <div class="card"><div class="card-header"><h3>Customers (${customers.length})</h3></div><div class="table-wrap"><table><thead><tr><th>Name</th><th>Type</th><th>State</th><th>GSTIN</th><th>Contact</th></tr></thead><tbody>
    ${customers.map((c) => `<tr><td><strong>${c.name}</strong></td><td><span class="badge">${c.type}</span></td><td>${c.state}</td><td><code>${c.gstin || '-'}</code></td><td>${c.contactInfo}</td></tr>`).join('')}
  </tbody></table></div></div>`;
  $('custForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await apiFetch('/customers', { method: 'POST', body: JSON.stringify({ name: $('cName').value, type: $('cType').value, state: $('cState').value, gstin: $('cGstin').value, contactInfo: $('cContact').value, billingAddress: $('cAddr').value, shippingAddress: $('cAddr').value }) });
    toast('Customer saved'); loadPage(state.page);
  });
  $('supForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await apiFetch('/suppliers', { method: 'POST', body: JSON.stringify({ name: $('sName').value, contactInfo: $('sContact').value }) });
    toast('Supplier saved'); loadPage(state.page);
  });
}

async function renderInventoryView(el) {
  const inv = await apiFetch('/inventory/summary');
  el.innerHTML = `
    <div class="kpi-grid">${kpiCard('Raw Material Value', fmtINR(inv.rawValuation))}${kpiCard('Packaging Value', fmtINR(inv.pkgValuation))}${kpiCard('Finished Goods Value', fmtINR(inv.finishedValuation))}${kpiCard('Low-Stock Items', inv.lowStock.length)}</div>
    <div class="card"><div class="card-header"><h3>Stock Availability</h3></div><div class="table-wrap"><table><thead><tr><th>Material / Product</th><th>Type</th><th>Balance</th><th>Valuation</th></tr></thead><tbody>
      ${inv.items.map((i) => `<tr><td><strong>${i.name}</strong></td><td><span class="badge">${i.materialType}</span></td><td>${i.balance} ${i.unit}</td><td>${fmtINR(i.valuation)}</td></tr>`).join('')}
    </tbody></table></div></div>`;
}

async function renderStockLedgerView(el) {
  const movements = await apiFetch('/inventory/movements');
  el.innerHTML = `<div class="card"><div class="card-header"><h3>Central Stock Ledger (${movements.length})</h3></div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Material</th><th>Type</th><th>Movement</th><th>Qty</th></tr></thead><tbody>
    ${movements.map((m) => `<tr><td class="muted">${fmtDate(m.createdAt)}</td><td><strong>${m.materialId}</strong></td><td>${m.materialType}</td><td><span class="badge badge-indigo">${m.movementType}</span></td><td>${Number(m.quantity) > 0 ? '+' : ''}${m.quantity}</td></tr>`).join('')}
  </tbody></table></div></div>`;
}

async function renderPurchasesCRUD(el, canWrite) {
  const [purchases, suppliers, units] = await Promise.all([apiFetch('/inventory/purchases'), apiFetch('/suppliers'), apiFetch('/products/units')]);
  el.innerHTML = `
    ${canWrite ? `<div class="card"><div class="card-header"><h3>Record Material Purchase</h3></div><form id="purForm"><div class="form-row">
      <div class="field"><label>Supplier</label><select id="puSup">${suppliers.map((s) => `<option value="${s.id}">${s.name}</option>`).join('')}</select></div>
      <div class="field"><label>Invoice #</label><input id="puInv" required placeholder="SUP-2026-102" /></div>
      <div class="field"><label>Material Code</label><input id="puMat" required placeholder="Raw-TUR-ORG-01" /></div>
      <div class="field"><label>Type</label><select id="puType"><option>RAW</option><option>PACKAGING</option></select></div>
      <div class="field"><label>Qty</label><input id="puQty" type="number" step="0.1" value="50" required /></div>
      <div class="field"><label>Unit</label><select id="puUnit">${units.map((u) => `<option value="${u.id}">${u.name}</option>`).join('')}</select></div>
      <div class="field"><label>Rate (₹)</label><input id="puRate" type="number" step="0.01" value="120" required /></div>
    </div><button class="btn btn-primary">+ Record Purchase</button></form></div>` : ''}
    <div class="card"><div class="card-header"><h3>Purchase Register (${purchases.length})</h3></div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Invoice #</th><th>Supplier</th><th>Items</th><th>Total</th></tr></thead><tbody>
      ${purchases.map((p) => `<tr><td class="muted">${fmtDate(p.purchaseDate)}</td><td><strong>${p.invoiceNumber}</strong></td><td>${p.supplier?.name}</td><td>${p.items.map((i) => `${i.materialId} × ${i.quantity}`).join(', ')}</td><td><strong>${fmtINR(p.totalAmount)}</strong></td></tr>`).join('')}
    </tbody></table></div></div>`;
  if (canWrite) {
    $('purForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiFetch('/inventory/purchases', { method: 'POST', body: JSON.stringify({ supplierId: $('puSup').value, invoiceNumber: $('puInv').value, materialId: $('puMat').value, materialType: $('puType').value, quantity: Number($('puQty').value), unitId: $('puUnit').value, rate: Number($('puRate').value) }) });
      toast('Purchase recorded & stock updated'); loadPage(state.page);
    });
  }
}

async function renderProductionCRUD(el, canWrite) {
  const [runs, products] = await Promise.all([apiFetch('/production'), apiFetch('/products')]);
  const variants = products.flatMap((p) => p.variants.map((v) => ({ id: v.id, label: `${p.name} (${v.packSize}${v.unit?.name || ''})` })));
  el.innerHTML = `
    ${canWrite ? `<div class="card"><div class="card-header"><h3>Start Production Run</h3></div><form id="runForm"><div class="form-row">
      <div class="field"><label>Product</label><select id="rVar">${variants.map((v) => `<option value="${v.id}">${v.label}</option>`).join('')}</select></div>
      <div class="field"><label>Batch Size (kg)</label><input id="rBatch" type="number" value="100" required /></div>
      <div class="field"><label>Planned Output</label><input id="rPlan" type="number" value="200" required /></div>
    </div><button class="btn btn-primary">+ Start Batch</button></form></div>` : ''}
    <div class="card"><div class="card-header"><h3>Production Runs (${runs.length})</h3></div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Product</th><th>Batch</th><th>Planned</th><th>Output</th><th>Action</th></tr></thead><tbody>
      ${runs.map((r) => `<tr><td class="muted">${fmtDate(r.createdAt)}</td><td><strong>${r.productVariant?.product?.name}</strong></td><td>${r.batchSize}</td><td>${r.plannedOutput}</td><td>${r.actualOutput ? `<span class="badge badge-green">${r.actualOutput.goodPackets} good / ${r.actualOutput.damagedPackets} dmg</span>` : '<span class="badge badge-amber">In Progress</span>'}</td><td>${canWrite ? `<button class="btn btn-sm btn-outline" data-rec-out="${r.id}">Record Output</button>` : '-'}</td></tr>`).join('')}
    </tbody></table></div></div>`;
  if (canWrite) {
    $('runForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiFetch('/production', { method: 'POST', body: JSON.stringify({ productVariantId: $('rVar').value, batchSize: Number($('rBatch').value), plannedOutput: Number($('rPlan').value) }) });
      toast('Production run started'); loadPage(state.page);
    });
    el.querySelectorAll('[data-rec-out]').forEach((btn) => btn.addEventListener('click', () => {
      openModal('Record Production Output', `<form id="outForm"><div class="form-row"><div class="field"><label>Good Packets</label><input id="oGood" type="number" value="195" required /></div><div class="field"><label>Damaged</label><input id="oDmg" type="number" value="5" required /></div><div class="field"><label>Pkg Damaged</label><input id="oPkg" type="number" value="2" required /></div><div class="field"><label>Cartons</label><input id="oCart" type="number" value="10" required /></div></div><button class="btn btn-primary btn-full">Save Output</button></form>`, () => {
        $('outForm').addEventListener('submit', async (e) => {
          e.preventDefault();
          await apiFetch(`/production/${btn.dataset.recOut}/output`, { method: 'POST', body: JSON.stringify({ goodPackets: Number($('oGood').value), damagedPackets: Number($('oDmg').value), packagingDamaged: Number($('oPkg').value), cartonsUsed: Number($('oCart').value) }) });
          closeModal(); toast('Output recorded'); loadPage(state.page);
        });
      });
    }));
  }
}

async function renderExpensesCRUD(el, canWrite) {
  const expenses = await apiFetch('/inventory/expenses');
  el.innerHTML = `
    ${canWrite ? `<div class="card"><div class="card-header"><h3>Record Factory / Operational Expense</h3></div><form id="expForm"><div class="form-row"><div class="field"><label>Description</label><input id="eDesc" required /></div><div class="field"><label>Amount (₹)</label><input id="eAmt" type="number" step="0.01" required /></div></div><button class="btn btn-primary">+ Record Expense</button></form></div>` : ''}
    <div class="card"><div class="card-header"><h3>Production &amp; Operating Expenses (${expenses.length})</h3></div><div class="table-wrap"><table><thead><tr><th>Date</th><th>Description</th><th>Amount</th></tr></thead><tbody>
      ${expenses.map((x) => `<tr><td class="muted">${fmtDate(x.expenseDate)}</td><td><strong>${x.description}</strong></td><td><strong>${fmtINR(x.amount)}</strong></td></tr>`).join('')}
    </tbody></table></div></div>`;
  if (canWrite) {
    $('expForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiFetch('/inventory/expenses', { method: 'POST', body: JSON.stringify({ description: $('eDesc').value, amount: Number($('eAmt').value) }) });
      toast('Expense recorded'); loadPage(state.page);
    });
  }
}

async function renderAuditLogView(el) {
  const logs = await apiFetch('/audit');
  el.innerHTML = `<div class="card"><div class="card-header"><h3>Immutable Audit Trail (${logs.length})</h3><button class="btn btn-sm btn-outline" onclick="exportTableCSV('audit-log.csv', this.closest('.card').querySelector('table'))">⬇ Export CSV</button></div>
    <div class="table-wrap"><table><thead><tr><th>Timestamp</th><th>User</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead><tbody>
      ${logs.map((l) => `<tr><td class="muted">${fmtDate(l.createdAt)}</td><td><strong>${l.userName}</strong></td><td><span class="badge badge-indigo">${l.action}</span></td><td>${l.entity || '-'}</td><td>${l.details || '-'}</td></tr>`).join('')}
    </tbody></table></div></div>`;
}

async function renderExportCenter(el) {
  el.innerHTML = `
    <div class="card">
      <div class="card-header"><h3>Reports &amp; CSV Export Center</h3></div>
      <p class="muted" style="margin-bottom:1rem;">Download live database registers as CSV spreadsheets for Excel, Tally, or GST filing.</p>
      <div style="display:flex;gap:0.75rem;flex-wrap:wrap;">
        <button class="btn btn-primary" onclick="downloadJsonAsCsv('/invoices', 'sales-gst-register.csv')">⬇ Sales &amp; GST Register</button>
        <button class="btn btn-outline" onclick="downloadJsonAsCsv('/inventory/purchases', 'purchase-register.csv')">⬇ Purchase Register</button>
        <button class="btn btn-outline" onclick="downloadJsonAsCsv('/inventory/movements', 'stock-ledger.csv')">⬇ Stock Ledger</button>
        <button class="btn btn-outline" onclick="downloadJsonAsCsv('/audit', 'audit-trail.csv')">⬇ Audit Trail</button>
      </div>
    </div>
  `;
}

function exportTableCSV(filename, table) {
  const rows = Array.from(table.querySelectorAll('tr')).map((tr) =>
    Array.from(tr.querySelectorAll('th,td')).map((c) => `"${c.innerText.replace(/"/g, '""')}"`).join(',')
  );
  const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

async function downloadJsonAsCsv(endpoint, filename) {
  try {
    const data = await apiFetch(endpoint);
    if (!Array.isArray(data) || !data.length) return toast('No records to export', 'error');
    const keys = Object.keys(data[0]).filter((k) => typeof data[0][k] !== 'object');
    const lines = [keys.join(','), ...data.map((row) => keys.map((k) => `"${String(row[k] ?? '').replace(/"/g, '""')}"`).join(','))];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    toast(`Exported ${filename}`);
  } catch (err) {
    toast(err.message, 'error');
  }
}
