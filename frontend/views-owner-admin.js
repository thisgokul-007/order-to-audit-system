// views-owner-admin.js — Owner (Executive) & Administrator (Factory Operations) workspaces

async function renderOwnerAdminPage(page, el) {
  // Combined 7-item direct pages
  if (page === 'owner-prod-inv') {
    return renderMultiSection(el, [
      (c) => renderOwnerAdminPage('owner-production', c),
      (c) => renderOwnerAdminPage('owner-inventory', c),
    ]);
  }
  if (page === 'owner-finance') {
    return renderMultiSection(el, [
      (c) => renderOwnerAdminPage('owner-financial', c),
      (c) => renderOwnerAdminPage('owner-profitability', c),
      (c) => renderPurchasesCRUD(c, false),
      (c) => renderExpensesCRUD(c, false),
    ]);
  }
  if (page === 'owner-audit-reports') {
    return renderMultiSection(el, [
      (c) => renderAuditLogView(c),
      (c) => renderOwnerAdminPage('owner-alerts', c),
      (c) => renderExportCenter(c),
    ]);
  }
  if (page === 'owner-user-settings') {
    return renderMultiSection(el, [
      (c) => renderOwnerAdminPage('owner-users', c),
      (c) => renderOwnerAdminPage('owner-settings', c),
      (c) => renderOwnerAdminPage('owner-employees', c),
      (c) => renderOwnerAdminPage('owner-partners', c),
    ]);
  }
  if (page === 'admin-sales-orders') {
    return renderMultiSection(el, [
      (c) => renderOwnerAdminPage('admin-incoming', c),
      (c) => renderOrdersCRUD(c, true),
    ]);
  }
  if (page === 'admin-invoices-payments') {
    return renderMultiSection(el, [
      (c) => renderInvoicesCRUD(c, true),
      (c) => renderRolePage('acct-credit-notes', c),
    ]);
  }
  if (page === 'admin-products-inv') {
    return renderMultiSection(el, [
      (c) => renderProductsCRUD(c, true),
      (c) => renderInventoryView(c),
      (c) => renderStockLedgerView(c),
    ]);
  }
  if (page === 'admin-purchases-reports') {
    return renderMultiSection(el, [
      (c) => renderPurchasesCRUD(c, true),
      (c) => renderExpensesCRUD(c, true),
      (c) => renderExportCenter(c),
    ]);
  }

  // ---------------- OWNER VIEWS ----------------
  if (page === 'owner-overview') {
    const [s, invSum, analytics, orders, audit] = await Promise.all([
      apiFetch('/audit/summary'),
      apiFetch('/inventory/summary'),
      apiFetch('/audit/analytics'),
      apiFetch('/orders'),
      apiFetch('/audit'),
    ]);
    el.innerHTML = `
      ${welcomeBanner('Executive Control Center', 'Real-time financial, manufacturing, inventory & compliance telemetry')}
      <div class="kpi-grid">
        ${kpiCard("Today's Revenue", fmtINR(s.todayRevenue), 'Posted GST invoices today')}
        ${kpiCard('Monthly Revenue', fmtINR(s.totalInvoiced), `${s.invoicesCount} total invoices`)}
        ${kpiCard('Total Orders', s.ordersCount, `${s.awaitingApprovalCount + s.awaitingInvoicingCount} pending`)}
        ${kpiCard('Total Production', s.totalGoodPackets, `${s.productionRunsCount} batch runs`)}
        ${kpiCard('Finished Goods Value', fmtINR(invSum.finishedValuation), 'From stock ledger')}
        ${kpiCard('Raw & Pkg Valuation', fmtINR(invSum.rawValuation + invSum.pkgValuation), `${invSum.lowStock.length} low-stock items`)}
        ${kpiCard('Total Purchases', fmtINR(s.totalPurchases), 'Recorded supplier bills')}
        ${kpiCard('Outstanding Receivables', fmtINR(s.outstandingBalance), `Collected: ${fmtINR(s.totalCollected)}`)}
        ${kpiCard('Est. Gross Profit', fmtINR(s.estimatedGrossProfit), 'Taxable − Purchases − Expenses', s.estimatedGrossProfit >= 0 ? 'var(--success)' : 'var(--danger)')}
        ${kpiCard('Production Efficiency', `${s.productionEfficiency.toFixed(1)}%`, 'Actual vs planned output')}
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h3>Top Selling &amp; Profitable Products</h3></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Product</th><th>Price</th><th>Margin %</th><th>Revenue</th><th>Est. Profit</th></tr></thead>
            <tbody>
              ${analytics.productProfitability.map((p) => `<tr>
                <td><strong>${p.name}</strong><div class="muted">${p.sku}</div></td>
                <td>${fmtINR(p.sellingPrice)}</td>
                <td><span class="badge badge-green">${p.marginPct.toFixed(1)}%</span></td>
                <td>${fmtINR(p.totalRevenue)}</td>
                <td><strong>${fmtINR(p.estimatedProfit)}</strong></td>
              </tr>`).join('')}
            </tbody>
          </table></div>
        </div>

        <div class="card">
          <div class="card-header"><h3>Operational Alerts &amp; Pending Receivables</h3></div>
          ${invSum.lowStock.length ? invSum.lowStock.map((i) => `<div class="bar-row"><span class="badge badge-amber">LOW STOCK</span> <strong>${i.name}</strong>: ${i.balance} ${i.unit}</div>`).join('') : '<p class="muted">No low-stock materials.</p>'}
          <hr style="border:none;border-top:1px solid var(--border);margin:1rem 0;">
          ${analytics.ageing.length ? analytics.ageing.map((a) => `<div class="bar-row"><span class="badge badge-indigo">${a.invoiceNumber}</span> <strong>${a.customerName}</strong> — Due ${fmtINR(a.balance)} (${a.bucket})</div>`).join('') : '<p class="muted">All invoices settled.</p>'}
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h3>Recent Orders</h3></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Customer</th><th>Value</th><th>Status</th></tr></thead>
            <tbody>${orders.slice(0, 5).map((o) => `<tr><td>${o.customer?.name}</td><td>${fmtINR(o.items.reduce((a, b) => a + Number(b.totalPrice), 0))}</td><td><span class="badge badge-indigo">${o.status}</span></td></tr>`).join('')}</tbody>
          </table></div>
        </div>
        <div class="card">
          <div class="card-header"><h3>Recent Audit Trail</h3></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Action</th><th>Details</th><th>User</th></tr></thead>
            <tbody>${audit.slice(0, 5).map((l) => `<tr><td><span class="badge">${l.action}</span></td><td>${l.details || '-'}</td><td class="muted">${l.userName}</td></tr>`).join('')}</tbody>
          </table></div>
        </div>
      </div>
    `;
    return;
  }

  if (page === 'owner-analytics') {
    const [s, a] = await Promise.all([apiFetch('/audit/summary'), apiFetch('/audit/analytics')]);
    const maxCat = Math.max(1, ...Object.values(a.byCategory));
    el.innerHTML = `
      <div class="kpi-grid">
        ${kpiCard('Total Sales (Invoiced)', fmtINR(s.totalInvoiced), `${s.invoicesCount} invoices`)}
        ${kpiCard('Total Purchases', fmtINR(s.totalPurchases), 'Direct procurement')}
        ${kpiCard('Retailer Revenue', fmtINR(a.byType.RETAILER || 0), 'Retail channel')}
        ${kpiCard('Distributor Revenue', fmtINR(a.byType.DISTRIBUTOR || 0), 'Wholesale channel')}
      </div>
      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h3>Revenue by Product Category</h3></div>
          ${Object.entries(a.byCategory).map(([cat, val]) => barRow(cat, fmtINR(val), (val / maxCat) * 100)).join('') || '<p class="muted">No category revenue yet</p>'}
        </div>
        <div class="card">
          <div class="card-header"><h3>Revenue by State</h3></div>
          ${Object.entries(a.byState).map(([st, val]) => barRow(st, fmtINR(val), (val / Math.max(1, s.totalInvoiced)) * 100, 'green')).join('') || '<p class="muted">No regional revenue yet</p>'}
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3>Purchase vs Sales &amp; Gross Profit Summary</h3></div>
        <p class="muted">Note: Gross profit below is an estimate computed as Taxable Sales minus Recorded Purchases and Factory Expenses.</p>
        ${barRow('Taxable Sales', fmtINR(s.totalTaxable), 100)}
        ${barRow('Purchases', fmtINR(s.totalPurchases), Math.min(100, (s.totalPurchases / Math.max(1, s.totalTaxable)) * 100), 'amber')}
        ${barRow('Est. Gross Profit', fmtINR(s.estimatedGrossProfit), Math.max(0, Math.min(100, (s.estimatedGrossProfit / Math.max(1, s.totalTaxable)) * 100)), 'green')}
      </div>
    `;
    return;
  }

  if (page === 'owner-sales') {
    const [a, orders] = await Promise.all([apiFetch('/audit/analytics'), apiFetch('/orders')]);
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Salesman Performance Comparison</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Salesman</th><th>Total Orders</th><th>Approved / Invoiced</th><th>Rejected</th><th>Total Sales Value</th></tr></thead>
          <tbody>
            ${a.salesmanPerf.map((sp) => `<tr>
              <td><strong>${sp.name}</strong></td>
              <td>${sp.ordersCount}</td>
              <td><span class="badge badge-green">${sp.approvedCount}</span></td>
              <td><span class="badge badge-amber">${sp.rejectedCount}</span></td>
              <td><strong>${fmtINR(sp.totalSalesValue)}</strong></td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </div>
      <div class="card">
        <div class="card-header"><h3>All Sales Orders (${orders.length})</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Customer</th><th>State</th><th>Salesman</th><th>Total</th><th>Status</th></tr></thead>
          <tbody>
            ${orders.map((o) => `<tr>
              <td class="muted">${fmtDate(o.createdAt)}</td>
              <td><strong>${o.customer?.name}</strong></td>
              <td>${o.customer?.state}</td>
              <td>${o.salesman?.name || '-'}</td>
              <td>${fmtINR(o.items.reduce((s, i) => s + Number(i.totalPrice), 0))}</td>
              <td><span class="badge badge-indigo">${o.status}</span></td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </div>
    `;
    return;
  }

  if (page === 'owner-production') {
    const [runs, expenses] = await Promise.all([apiFetch('/production'), apiFetch('/inventory/expenses')]);
    const totalExp = expenses.reduce((s, e) => s + Number(e.amount), 0);
    const totalGood = runs.reduce((s, r) => s + (r.actualOutput ? Number(r.actualOutput.goodPackets) : 0), 0);
    const costPerPacket = totalGood > 0 ? totalExp / totalGood : 0;
    el.innerHTML = `
      <div class="kpi-grid">
        ${kpiCard('Production Runs', runs.length, 'Total batches')}
        ${kpiCard('Good Packets Produced', totalGood, 'Verified output')}
        ${kpiCard('Labour & Overhead', fmtINR(totalExp), 'Recorded factory expenses')}
        ${kpiCard('Est. Expense / Packet', fmtINR(costPerPacket), 'Overhead allocation')}
      </div>
      <div class="card">
        <div class="card-header"><h3>Production Run Drill-Down</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Product</th><th>Batch</th><th>Planned</th><th>Good</th><th>Damaged</th><th>Yield %</th></tr></thead>
          <tbody>
            ${runs.map((r) => {
              const good = r.actualOutput ? Number(r.actualOutput.goodPackets) : 0;
              const dmg = r.actualOutput ? Number(r.actualOutput.damagedPackets) : 0;
              const y = Number(r.plannedOutput) > 0 ? ((good / Number(r.plannedOutput)) * 100).toFixed(1) : '0.0';
              return `<tr>
                <td class="muted">${fmtDate(r.createdAt)}</td>
                <td><strong>${r.productVariant?.product?.name}</strong></td>
                <td>${r.batchSize}</td>
                <td>${r.plannedOutput}</td>
                <td><span class="badge badge-green">${good}</span></td>
                <td><span class="badge badge-amber">${dmg}</span></td>
                <td><strong>${y}%</strong></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div>
      </div>
    `;
    return;
  }

  if (page === 'owner-inventory') {
    const [inv, movements] = await Promise.all([apiFetch('/inventory/summary'), apiFetch('/inventory/movements')]);
    el.innerHTML = `
      <div class="kpi-grid">
        ${kpiCard('Raw Material Valuation', fmtINR(inv.rawValuation), 'Current stock value')}
        ${kpiCard('Packaging Valuation', fmtINR(inv.pkgValuation), 'Pouches & cartons')}
        ${kpiCard('Finished Goods Valuation', fmtINR(inv.finishedValuation), 'Ready for dispatch')}
        ${kpiCard('Low-Stock Alerts', inv.lowStock.length, 'Items below threshold')}
      </div>
      <div class="card">
        <div class="card-header"><h3>Current Stock Levels</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Material / SKU</th><th>Type</th><th>Balance</th><th>Unit Cost</th><th>Valuation</th></tr></thead>
          <tbody>
            ${inv.items.map((i) => `<tr>
              <td><strong>${i.name}</strong></td>
              <td><span class="badge">${i.materialType}</span></td>
              <td>${i.balance} ${i.unit}</td>
              <td>${fmtINR(i.unitCost)}</td>
              <td><strong>${fmtINR(i.valuation)}</strong></td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </div>
      <div class="card">
        <div class="card-header"><h3>Recent Stock Movements (${movements.length})</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Time</th><th>Material</th><th>Type</th><th>Movement</th><th>Qty</th></tr></thead>
          <tbody>
            ${movements.slice(0, 15).map((m) => `<tr>
              <td class="muted">${fmtDate(m.createdAt)}</td>
              <td>${m.materialId}</td>
              <td>${m.materialType}</td>
              <td><span class="badge badge-indigo">${m.movementType}</span></td>
              <td><strong>${Number(m.quantity) > 0 ? '+' : ''}${m.quantity}</strong></td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </div>
    `;
    return;
  }

  if (page === 'owner-profitability') {
    const a = await apiFetch('/audit/analytics');
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Product Unit Economics &amp; Estimated Profitability</h3></div>
        <p class="muted" style="margin-bottom:1rem;">Breakdown shows actual selling price &amp; invoiced revenue alongside estimated manufacturing cost components.</p>
        <div class="table-wrap"><table>
          <thead><tr><th>Product</th><th>Selling Price</th><th>Raw</th><th>Pkg</th><th>Labour+OH</th><th>Mfg Cost</th><th>Profit/Pkt</th><th>Margin %</th><th>Revenue</th></tr></thead>
          <tbody>
            ${a.productProfitability.map((p) => `<tr>
              <td><strong>${p.name}</strong></td>
              <td>${fmtINR(p.sellingPrice)}</td>
              <td>${fmtINR(p.rawCost)}</td>
              <td>${fmtINR(p.pkgCost)}</td>
              <td>${fmtINR(p.labourCost + p.overheadCost)}</td>
              <td>${fmtINR(p.mfgCost)}</td>
              <td><strong>${fmtINR(p.profitPerPacket)}</strong></td>
              <td><span class="badge badge-green">${p.marginPct.toFixed(1)}%</span></td>
              <td>${fmtINR(p.totalRevenue)}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </div>
    `;
    return;
  }

  if (page === 'owner-financial') {
    const [s, a] = await Promise.all([apiFetch('/audit/summary'), apiFetch('/audit/analytics')]);
    el.innerHTML = `
      <div class="kpi-grid">
        ${kpiCard('Actual Taxable Sales', fmtINR(s.totalTaxable), 'Posted GST invoices')}
        ${kpiCard('CGST + SGST', fmtINR(s.totalCgst + s.totalSgst), `CGST ${fmtINR(s.totalCgst)} · SGST ${fmtINR(s.totalSgst)}`)}
        ${kpiCard('IGST Collected', fmtINR(s.totalIgst), 'Inter-state supplies')}
        ${kpiCard('Actual Collections', fmtINR(s.totalCollected), `Receivables: ${fmtINR(s.outstandingBalance)}`)}
        ${kpiCard('Purchases & Expenses', fmtINR(s.totalPurchases + s.totalExpenses), `Purchases ${fmtINR(s.totalPurchases)}`)}
        ${kpiCard('Est. Gross Profit', fmtINR(s.estimatedGrossProfit), 'Estimated margin')}
      </div>
      <div class="card">
        <div class="card-header"><h3>Customer Receivables Ageing</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Invoice #</th><th>Customer</th><th>Total</th><th>Paid</th><th>Balance</th><th>Age Bucket</th></tr></thead>
          <tbody>
            ${a.ageing.map((r) => `<tr>
              <td><strong>${r.invoiceNumber}</strong></td>
              <td>${r.customerName}</td>
              <td>${fmtINR(r.totalAmount)}</td>
              <td>${fmtINR(r.paid)}</td>
              <td><strong>${fmtINR(r.balance)}</strong></td>
              <td><span class="badge badge-amber">${r.bucket}</span></td>
            </tr>`).join('') || '<tr><td colspan="6" class="muted">No outstanding receivables</td></tr>'}
          </tbody>
        </table></div>
      </div>
    `;
    return;
  }

  if (page === 'owner-partners') {
    const [customers, suppliers] = await Promise.all([apiFetch('/customers'), apiFetch('/suppliers')]);
    el.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h3>Top Customers (${customers.length})</h3></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Customer</th><th>Type</th><th>State</th><th>Orders</th></tr></thead>
            <tbody>${customers.map((c) => `<tr><td><strong>${c.name}</strong></td><td><span class="badge">${c.type}</span></td><td>${c.state}</td><td>${c.orders?.length || 0}</td></tr>`).join('')}</tbody>
          </table></div>
        </div>
        <div class="card">
          <div class="card-header"><h3>Suppliers (${suppliers.length})</h3></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Supplier</th><th>Contact</th><th>Purchases</th></tr></thead>
            <tbody>${suppliers.map((s) => `<tr><td><strong>${s.name}</strong></td><td class="muted">${s.contactInfo}</td><td>${s.purchases?.length || 0}</td></tr>`).join('')}</tbody>
          </table></div>
        </div>
      </div>
    `;
    return;
  }

  if (page === 'owner-employees') {
    const [a, logs] = await Promise.all([apiFetch('/audit/analytics'), apiFetch('/audit')]);
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Sales Team Activity</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Employee</th><th>Orders</th><th>Approved</th><th>Sales Value</th></tr></thead>
          <tbody>${a.salesmanPerf.map((s) => `<tr><td><strong>${s.name}</strong></td><td>${s.ordersCount}</td><td>${s.approvedCount}</td><td>${fmtINR(s.totalSalesValue)}</td></tr>`).join('')}</tbody>
        </table></div>
      </div>
      <div class="card">
        <div class="card-header"><h3>Recent Employee Transaction Activity</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Employee</th><th>Role</th><th>Action</th><th>Details</th><th>Time</th></tr></thead>
          <tbody>${logs.slice(0, 20).map((l) => `<tr><td><strong>${l.userName}</strong></td><td><span class="badge">${l.userRole || 'System'}</span></td><td>${l.action}</td><td>${l.details || '-'}</td><td class="muted">${fmtDate(l.createdAt)}</td></tr>`).join('')}</tbody>
        </table></div>
      </div>
    `;
    return;
  }

  if (page === 'owner-audit') return renderAuditLogView(el);

  if (page === 'owner-alerts') {
    const [inv, orders, a] = await Promise.all([apiFetch('/inventory/summary'), apiFetch('/orders'), apiFetch('/audit/analytics')]);
    const pending = orders.filter((o) => o.status === 'SUBMITTED');
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Active Business Exceptions &amp; Alerts</h3></div>
        ${inv.lowStock.map((i) => `<div class="bar-row"><span class="badge badge-amber">LOW STOCK</span> <strong>${i.name}</strong> balance is ${i.balance} ${i.unit}</div>`).join('')}
        ${pending.map((o) => `<div class="bar-row"><span class="badge badge-indigo">PENDING APPROVAL</span> Order from <strong>${o.customer?.name}</strong> awaiting Admin approval</div>`).join('')}
        ${a.ageing.map((r) => `<div class="bar-row"><span class="badge badge-amber">RECEIVABLE DUE</span> ${r.invoiceNumber} (${r.customerName}) — ${fmtINR(r.balance)}</div>`).join('')}
        ${!inv.lowStock.length && !pending.length && !a.ageing.length ? '<p class="muted">No active alerts.</p>' : ''}
      </div>
    `;
    return;
  }

  if (page === 'owner-reports' || page === 'admin-reports') return renderExportCenter(el);

  if (page === 'owner-users') {
    const [users, roles] = await Promise.all([apiFetch('/auth/users'), apiFetch('/auth/roles')]);
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>User &amp; Role Management</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Name</th><th>Email</th><th>Current Role</th><th>Change Role</th></tr></thead>
          <tbody>
            ${users.map((u) => `<tr>
              <td><strong>${u.name}</strong></td>
              <td>${u.email}</td>
              <td><span class="badge badge-indigo">${u.role?.name}</span></td>
              <td>
                <select class="role-select" data-uid="${u.id}">
                  ${roles.map((r) => `<option value="${r.id}" ${r.id === u.roleId ? 'selected' : ''}>${r.name}</option>`).join('')}
                </select>
              </td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </div>
    `;
    el.querySelectorAll('.role-select').forEach((sel) => {
      sel.addEventListener('change', async () => {
        try {
          await apiFetch(`/auth/users/${sel.dataset.uid}/role`, {
            method: 'PATCH',
            body: JSON.stringify({ roleId: sel.value }),
          });
          toast('User role updated');
          loadPage('owner-users');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });
    return;
  }

  if (page === 'owner-settings') {
    const cfg = await apiFetch('/audit/settings');
    el.innerHTML = `
      <div class="card" style="max-width:680px;">
        <div class="card-header"><h3>Business &amp; Threshold Settings</h3></div>
        <form id="settingsForm">
          <div class="field"><label>Company Name</label><input id="cfgName" value="${cfg.companyName}" required /></div>
          <div class="form-row">
            <div class="field"><label>Company GSTIN</label><input id="cfgGstin" value="${cfg.companyGstin}" required /></div>
            <div class="field"><label>Home State (CGST/SGST)</label><input id="cfgState" value="${cfg.homeState}" required /></div>
          </div>
          <div class="form-row">
            <div class="field"><label>Low Stock Threshold</label><input id="cfgLow" type="number" value="${cfg.lowStockThreshold}" required /></div>
            <div class="field"><label>Order Approval Limit (₹)</label><input id="cfgLimit" type="number" value="${cfg.orderApprovalLimit}" required /></div>
          </div>
          <button type="submit" class="btn btn-primary">Save Business Settings</button>
        </form>
      </div>
    `;
    $('settingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/audit/settings', {
          method: 'PUT',
          body: JSON.stringify({
            companyName: $('cfgName').value,
            companyGstin: $('cfgGstin').value,
            homeState: $('cfgState').value,
            lowStockThreshold: Number($('cfgLow').value),
            orderApprovalLimit: Number($('cfgLimit').value),
          }),
        });
        toast('Business settings saved');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    return;
  }

  // ---------------- ADMINISTRATOR VIEWS ----------------
  if (page === 'admin-dashboard') {
    const [s, inv, orders] = await Promise.all([
      apiFetch('/audit/summary'),
      apiFetch('/inventory/summary'),
      apiFetch('/orders'),
    ]);
    el.innerHTML = `
      ${welcomeBanner('Factory Operations Control Center', 'Daily order approvals, GST billing, dispatch & inventory coordination')}
      <div class="kpi-grid">
        ${kpiCard('Orders Today', s.todayOrdersCount, 'New incoming orders')}
        ${kpiCard('Awaiting Approval', s.awaitingApprovalCount, 'Submitted by sales team')}
        ${kpiCard('Awaiting Invoicing', s.awaitingInvoicingCount, 'Approved orders ready to bill')}
        ${kpiCard('Awaiting Dispatch', s.awaitingDispatchCount, `Today dispatched: ${s.todayDispatchesCount}`)}
        ${kpiCard('Payments Today', fmtINR(s.todayPayments), `Outstanding: ${fmtINR(s.outstandingBalance)}`)}
        ${kpiCard('Low-Stock Alerts', inv.lowStock.length, 'Materials below threshold')}
      </div>
      <div class="card">
        <div class="card-header">
          <h3>Orders Requiring Action</h3>
          <button class="btn btn-sm btn-primary" onclick="loadPage('admin-incoming')">Open Incoming Queue</button>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Customer</th><th>Salesman</th><th>Total</th><th>Status</th><th>Quick Action</th></tr></thead>
          <tbody>
            ${orders.slice(0, 8).map((o) => `<tr>
              <td><strong>${o.customer?.name}</strong></td>
              <td>${o.salesman?.name || '-'}</td>
              <td>${fmtINR(o.items.reduce((a, b) => a + Number(b.totalPrice), 0))}</td>
              <td><span class="badge badge-indigo">${o.status}</span></td>
              <td>
                ${o.status === 'SUBMITTED' ? `<button class="btn btn-sm btn-success" data-approve="${o.id}">Approve</button>` : ''}
                ${o.status === 'APPROVED' ? `<button class="btn btn-sm btn-primary" data-geninv="${o.id}">Generate Invoice</button>` : ''}
              </td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </div>
    `;
    bindOrderActionButtons(el, 'admin-dashboard');
    return;
  }

  if (page === 'admin-incoming') {
    const orders = await apiFetch('/orders');
    const pending = orders.filter((o) => o.status === 'SUBMITTED' || o.status === 'APPROVED');
    el.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Incoming &amp; Pending Orders (${pending.length})</h3></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${pending.map((o) => `<tr>
              <td class="muted">${fmtDate(o.createdAt)}</td>
              <td><strong>${o.customer?.name}</strong><div class="muted">${o.customer?.state}</div></td>
              <td>${o.items.map((i) => `${i.productVariant?.product?.name} × ${i.quantity} @ ${fmtINR(i.unitPrice)}`).join('<br>')}</td>
              <td><strong>${fmtINR(o.items.reduce((a, b) => a + Number(b.totalPrice), 0))}</strong></td>
              <td><span class="badge badge-amber">${o.status}</span></td>
              <td style="display:flex;gap:0.4rem;flex-wrap:wrap;">
                ${o.status === 'SUBMITTED' ? `<button class="btn btn-sm btn-success" data-approve="${o.id}">Approve</button><button class="btn btn-sm btn-outline" data-reject="${o.id}">Reject</button>` : ''}
                ${o.status === 'APPROVED' ? `<button class="btn btn-sm btn-primary" data-geninv="${o.id}">Generate GST Invoice</button>` : ''}
              </td>
            </tr>`).join('') || '<tr><td colspan="6" class="muted">No incoming orders pending.</td></tr>'}
          </tbody>
        </table></div>
      </div>
    `;
    bindOrderActionButtons(el, 'admin-incoming');
    return;
  }

  if (page === 'admin-orders') return renderOrdersCRUD(el, true);
  if (page === 'admin-invoices' || page === 'admin-dispatch' || page === 'admin-payments') {
    return renderInvoicesCRUD(el, true, page);
  }
  if (page === 'admin-customers' || page === 'admin-suppliers') return renderCustomersSuppliersCRUD(el);
  if (page === 'admin-products') return renderProductsCRUD(el, true);
  if (page === 'admin-inventory') return renderInventoryView(el);
  if (page === 'admin-purchases') return renderPurchasesCRUD(el, true);
  if (page === 'admin-ledger') return renderStockLedgerView(el);
  if (page === 'admin-production') return renderProductionCRUD(el, false);
  if (page === 'admin-expenses') return renderExpensesCRUD(el, true);
}

function bindOrderActionButtons(el, reloadPage) {
  el.querySelectorAll('[data-approve]').forEach((b) =>
    b.addEventListener('click', async () => {
      await apiFetch(`/orders/${b.dataset.approve}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'APPROVED' }) });
      toast('Order approved');
      loadPage(reloadPage);
    })
  );
  el.querySelectorAll('[data-reject]').forEach((b) =>
    b.addEventListener('click', async () => {
      await apiFetch(`/orders/${b.dataset.reject}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'REJECTED' }) });
      toast('Order rejected');
      loadPage(reloadPage);
    })
  );
  el.querySelectorAll('[data-geninv]').forEach((b) =>
    b.addEventListener('click', async () => {
      const inv = await apiFetch(`/orders/${b.dataset.geninv}/invoice`, { method: 'POST' });
      toast(`Generated ${inv.invoiceNumber}`);
      loadPage(reloadPage);
    })
  );
}
