<?php

function handleCustomers(): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    $method = $_SERVER['REQUEST_METHOD'];

    if ($method === 'GET') {
        $companyId = (string)($_GET['companyId'] ?? '');
        $search = trim((string)($_GET['search'] ?? ''));
        $page = max(1, (int)($_GET['page'] ?? 1));
        $limit = max(1, (int)($_GET['limit'] ?? 50));
        if (!$companyId) jsonError('companyId parameter is required', 400);
        if (!hasCompanyAccess($auth, $companyId)) jsonError('Forbidden', 403);

        $all = JsonStore::find('customers', function ($c) use ($companyId, $search) {
            if ($companyId !== 'ALL' && (string)($c['companyId'] ?? '') !== $companyId) return false;
            if (!$search) return true;
            return matchesRegexI($c['fullName'] ?? '', $search)
                || matchesRegexI($c['displayName'] ?? '', $search)
                || matchesRegexI($c['companyName'] ?? '', $search)
                || matchesRegexI($c['customerId'] ?? '', $search)
                || matchesRegexI($c['email'] ?? '', $search)
                || matchesRegexI($c['mobile'] ?? '', $search);
        });
        usort($all, fn($a, $b) => strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? '')));

        $total = count($all);
        $slice = array_slice($all, ($page - 1) * $limit, $limit);

        // Compute receivables from invoices
        $receivables = [];
        foreach (JsonStore::all('invoices') as $inv) {
            if ($companyId !== 'ALL' && (string)($inv['companyId'] ?? '') !== $companyId) continue;
            if (($inv['paymentStatus'] ?? '') === 'CANCELLED') continue;
            $out = (float)($inv['outstandingAmount'] ?? 0);
            if ($out <= 0) continue;
            $cid = (string)($inv['customerId'] ?? '');
            if ($cid) {
                $receivables[$cid] = ($receivables[$cid] ?? 0) + (float)($inv['baseOutstandingAmount'] ?? $out);
            }
        }

        $customers = array_map(function ($c) use ($receivables) {
            $cid = (string)($c['customerId'] ?? '');
            $oid = (string)($c['_id'] ?? '');
            $c['receivablesBCY'] = $receivables[$cid] ?? $receivables[$oid] ?? 0;
            return $c;
        }, $slice);

        jsonSuccess([
            'customers' => $customers,
            'pagination' => [
                'total' => $total,
                'page' => $page,
                'limit' => $limit,
                'pages' => max(1, (int)ceil($total / $limit)),
            ],
        ]);
    }

    if ($method === 'POST') {
        $body = getJsonBody();
        $companyId = (string)($body['companyId'] ?? '');
        if (!$companyId) jsonError('companyId is required', 400);
        if (!hasCompanyAccess($auth, $companyId)) jsonError('Forbidden', 403);

        $fullName = trim((string)($body['fullName'] ?? $body['displayName'] ?? ''));
        if (!$fullName) jsonError('Customer name is required', 400);

        $customerId = trim((string)($body['customerId'] ?? ''));
        if (!$customerId) {
            $max = 0;
            foreach (JsonStore::all('customers') as $c) {
                if ((string)($c['companyId'] ?? '') !== $companyId) continue;
                $n = extractTrailingNumber($c['customerId'] ?? '');
                if ($n > $max) $max = $n;
            }
            $next = $max + 1;
            $customerId = 'CUSID' . str_pad((string)$next, 4, '0', STR_PAD_LEFT);
        }

        $doc = array_merge($body, [
            'companyId' => $companyId,
            'customerId' => $customerId,
            'fullName' => $fullName,
            'displayName' => trim((string)($body['displayName'] ?? $fullName)),
            'email' => trim((string)($body['email'] ?? '')),
            'mobile' => trim((string)($body['mobile'] ?? $body['phone'] ?? '')),
            'phone' => trim((string)($body['phone'] ?? $body['mobile'] ?? '')),
        ]);
        $created = JsonStore::insert('customers', $doc);
        jsonSuccess($created, 201);
    }

    if ($method === 'PUT') {
        $body = getJsonBody();
        $id = (string)($body['_id'] ?? $body['id'] ?? '');
        if (!$id) jsonError('Customer ID required', 400);
        $existing = JsonStore::findById('customers', $id);
        if (!$existing) jsonError('Customer not found', 404);
        if (!hasCompanyAccess($auth, (string)($existing['companyId'] ?? ''))) jsonError('Forbidden', 403);

        $patch = $body;
        unset($patch['_id'], $patch['id']);
        $updated = JsonStore::updateById('customers', $id, $patch);

        // Sync customer name/email/mobile to Invoices, Quotations, and Credit Notes
        $newName = trim((string)($updated['displayName'] ?? $updated['fullName'] ?? ''));
        $cid = (string)($updated['customerId'] ?? '');
        if ($newName && ($cid || $id)) {
            $matchCust = fn($r) => (string)($r['customerId'] ?? '') === $cid || (string)($r['customerId'] ?? '') === $id;
            $syncPatch = ['customerName' => $newName];
            if (isset($updated['email'])) $syncPatch['customerEmail'] = $updated['email'];
            if (isset($updated['mobile']) || isset($updated['phone'])) {
                $syncPatch['customerMobile'] = $updated['mobile'] ?? $updated['phone'];
            }
            JsonStore::updateMany('invoices', $matchCust, $syncPatch);
            JsonStore::updateMany('quotations', $matchCust, $syncPatch);
            JsonStore::updateMany('creditnotes', $matchCust, $syncPatch);
        }

        jsonSuccess($updated);
    }

    if ($method === 'DELETE') {
        $id = (string)($_GET['id'] ?? $_GET['_id'] ?? '');
        if (!$id) jsonError('Customer ID required', 400);
        $existing = JsonStore::findById('customers', $id);
        if (!$existing) jsonError('Customer not found', 404);
        if (!hasCompanyAccess($auth, (string)($existing['companyId'] ?? ''))) jsonError('Forbidden', 403);
        JsonStore::deleteById('customers', $id);
        jsonSuccess(['deleted' => true]);
    }

    jsonError('Method not allowed', 405);
}

function handleCustomerStatement(string $id): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    $customer = JsonStore::findById('customers', $id)
        ?? JsonStore::findOne('customers', fn($c) => (string)($c['customerId'] ?? '') === $id);
    if (!$customer) jsonError('Customer not found', 404);

    $cid = (string)($customer['customerId'] ?? '');
    $oid = (string)($customer['_id'] ?? '');
    $invoices = JsonStore::find('invoices', fn($i) => (string)($i['customerId'] ?? '') === $cid || (string)($i['customerId'] ?? '') === $oid);
    $payments = JsonStore::find('payments', fn($p) => ($p['entityType'] ?? '') === 'CUSTOMER' && ((string)($p['entityId'] ?? '') === $cid || (string)($p['entityId'] ?? '') === $oid));

    $lines = [];
    foreach ($invoices as $inv) {
        $lines[] = [
            'date' => $inv['invoiceDate'] ?? '',
            'reference' => $inv['invoiceNumber'] ?? '',
            'description' => 'Invoice ' . ($inv['bookingReference'] ?? ''),
            'debit' => (float)($inv['totalAmount'] ?? 0),
            'credit' => 0,
        ];
    }
    foreach ($payments as $p) {
        $lines[] = [
            'date' => $p['paymentDate'] ?? '',
            'reference' => $p['paymentNumber'] ?? '',
            'description' => 'Payment (' . ($p['paymentMethod'] ?? '') . ')',
            'debit' => 0,
            'credit' => (float)($p['amount'] ?? 0),
        ];
    }
    usort($lines, fn($a, $b) => strcmp((string)$a['date'], (string)$b['date']));
    $bal = 0;
    foreach ($lines as $i => $l) {
        $bal += $l['debit'] - $l['credit'];
        $lines[$i]['balance'] = $bal;
    }
    jsonSuccess(['customer' => $customer, 'statement' => $lines, 'closingBalance' => $bal]);
}

function handleVendors(): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    $method = $_SERVER['REQUEST_METHOD'];

    if ($method === 'GET') {
        $companyId = (string)($_GET['companyId'] ?? '');
        $search = trim((string)($_GET['search'] ?? ''));
        if (!$companyId) jsonError('companyId parameter is required', 400);
        if (!hasCompanyAccess($auth, $companyId)) jsonError('Forbidden', 403);

        $vendors = JsonStore::find('vendors', function ($v) use ($companyId, $search) {
            if ($companyId !== 'ALL' && (string)($v['companyId'] ?? '') !== $companyId) return false;
            if (!$search) return true;
            return matchesRegexI($v['vendorName'] ?? '', $search)
                || matchesRegexI($v['displayName'] ?? '', $search)
                || matchesRegexI($v['vendorCode'] ?? '', $search)
                || matchesRegexI($v['vendorId'] ?? '', $search)
                || matchesRegexI($v['email'] ?? '', $search)
                || matchesRegexI($v['phone'] ?? '', $search);
        });
        usort($vendors, function ($a, $b) {
            $oa = $a['displayOrder'] ?? 999999;
            $ob = $b['displayOrder'] ?? 999999;
            if ($oa !== $ob) return $oa <=> $ob;
            return strcmp((string)($a['vendorName'] ?? ''), (string)($b['vendorName'] ?? ''));
        });
        jsonSuccess($vendors);
    }

    if ($method === 'POST') {
        $body = getJsonBody();
        $companyId = (string)($body['companyId'] ?? '');
        if (!$companyId) jsonError('companyId is required', 400);
        if (!hasCompanyAccess($auth, $companyId)) jsonError('Forbidden', 403);
        $vName = trim((string)($body['vendorName'] ?? $body['displayName'] ?? ''));
        if (!$vName) jsonError('Vendor name is required', 400);

        $vendorId = trim((string)($body['vendorId'] ?? ''));
        if (!$vendorId) {
            $max = 0;
            foreach (JsonStore::all('vendors') as $v) {
                $n = extractTrailingNumber($v['vendorId'] ?? '');
                if ($n > $max) $max = $n;
            }
            $vendorId = 'VND' . str_pad((string)($max + 1), 4, '0', STR_PAD_LEFT);
        }

        $created = JsonStore::insert('vendors', array_merge($body, [
            'companyId' => $companyId,
            'vendorId' => $vendorId,
            'vendorName' => $vName,
            'displayName' => trim((string)($body['displayName'] ?? $vName)),
        ]));
        jsonSuccess($created, 201);
    }

    if ($method === 'PUT') {
        $body = getJsonBody();
        if (isset($body['orderedIds']) && is_array($body['orderedIds'])) {
            foreach ($body['orderedIds'] as $idx => $vid) {
                JsonStore::updateById('vendors', (string)$vid, ['displayOrder' => $idx]);
            }
            jsonSuccess(['reordered' => true]);
        }
        $id = (string)($body['_id'] ?? $body['id'] ?? '');
        if (!$id) jsonError('Vendor ID required', 400);
        $patch = $body;
        unset($patch['_id'], $patch['id']);
        $updated = JsonStore::updateById('vendors', $id, $patch);
        if (!$updated) jsonError('Vendor not found', 404);
        jsonSuccess($updated);
    }

    if ($method === 'DELETE') {
        $id = (string)($_GET['id'] ?? $_GET['_id'] ?? '');
        if (!$id) jsonError('Vendor ID required', 400);
        JsonStore::deleteById('vendors', $id);
        jsonSuccess(['deleted' => true]);
    }

    jsonError('Method not allowed', 405);
}

function handleVendorStatement(string $id): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    $vendor = JsonStore::findById('vendors', $id)
        ?? JsonStore::findOne('vendors', fn($v) => (string)($v['vendorId'] ?? '') === $id);
    if (!$vendor) jsonError('Vendor not found', 404);

    $vid = (string)($vendor['_id'] ?? '');
    $bills = JsonStore::find('bills', fn($b) => (string)($b['vendorId'] ?? '') === $vid && ($b['status'] ?? '') !== 'VOID');
    $lines = [];
    $bal = 0;
    usort($bills, fn($a, $b) => strcmp((string)($a['billDate'] ?? ''), (string)($b['billDate'] ?? '')));
    foreach ($bills as $b) {
        $amt = (float)($b['totalAmount'] ?? 0);
        $paid = ($b['status'] ?? '') === 'PAID' ? $amt : (float)($b['paidAmount'] ?? 0);
        $bal += $amt;
        $lines[] = [
            'date' => $b['billDate'] ?? '',
            'reference' => $b['billNumber'] ?? '',
            'description' => 'Bill ' . ($b['orderNumber'] ?? ''),
            'debit' => $amt,
            'credit' => 0,
            'balance' => $bal,
        ];
        if ($paid > 0) {
            $bal = max(0, $bal - $paid);
            $lines[] = [
                'date' => $b['billDate'] ?? '',
                'reference' => $b['billNumber'] ?? '',
                'description' => 'Payment Made',
                'debit' => 0,
                'credit' => $paid,
                'balance' => $bal,
            ];
        }
    }
    jsonSuccess(['vendor' => $vendor, 'statement' => $lines, 'closingBalance' => $bal]);
}

function handleItems(): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    $method = $_SERVER['REQUEST_METHOD'];

    if ($method === 'GET') {
        $companyId = (string)($_GET['companyId'] ?? '');
        $search = trim((string)($_GET['search'] ?? ''));
        $items = JsonStore::find('items', function ($it) use ($companyId, $search) {
            if ($companyId && $companyId !== 'ALL' && (string)($it['companyId'] ?? '') !== $companyId) return false;
            if ($search && !matchesRegexI($it['name'] ?? '', $search)) return false;
            return true;
        });
        if ($companyId && $companyId !== 'ALL' && !$search) {
            $hasChild = false;
            $hasInfant = false;
            foreach ($items as $it) {
                $n = strtoupper(trim((string)($it['name'] ?? '')));
                if ($n === 'CHILD') $hasChild = true;
                if ($n === 'INFANT') $hasInfant = true;
            }
            $seed = [];
            if (!$hasChild) $seed[] = ['name' => 'CHILD', 'price' => 0, 'airlineCode' => '', 'imageUrl' => '', 'description' => '2-11 YEARS', 'baggage' => '7+40KG', 'companyId' => $companyId];
            if (!$hasInfant) $seed[] = ['name' => 'INFANT', 'price' => 0, 'airlineCode' => '', 'imageUrl' => '', 'description' => '', 'baggage' => '10KG', 'companyId' => $companyId];
            if (!empty($seed)) {
                JsonStore::insertMany('items', $seed);
                $items = JsonStore::find('items', fn($it) => (string)($it['companyId'] ?? '') === $companyId);
            }
        }
        usort($items, function ($a, $b) {
            $oa = $a['displayOrder'] ?? 999999;
            $ob = $b['displayOrder'] ?? 999999;
            if ($oa !== $ob) return $oa <=> $ob;
            return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
        });
        jsonSuccess($items);
    }

    if ($method === 'POST') {
        $body = getJsonBody();
        $name = trim((string)($body['name'] ?? ''));
        if (!$name) jsonError('Item name is required', 400);
        $created = JsonStore::insert('items', [
            'name' => $name,
            'price' => is_numeric($body['price'] ?? null) ? (float)$body['price'] : 0,
            'airlineCode' => trim((string)($body['airlineCode'] ?? '')),
            'imageUrl' => trim((string)($body['imageUrl'] ?? '')),
            'description' => trim((string)($body['description'] ?? '')),
            'baggage' => trim((string)($body['baggage'] ?? '')),
            'companyId' => (string)($body['companyId'] ?? ($auth['assignedCompanies'][0] ?? 'all')),
        ]);
        jsonSuccess($created, 201);
    }

    if ($method === 'PUT') {
        $body = getJsonBody();
        if (isset($body['orderedIds']) && is_array($body['orderedIds'])) {
            foreach ($body['orderedIds'] as $idx => $iid) {
                JsonStore::updateById('items', (string)$iid, ['displayOrder' => $idx]);
            }
            jsonSuccess(['reordered' => true]);
        }
        $id = (string)($body['_id'] ?? $body['id'] ?? '');
        if (!$id) jsonError('Item ID required', 400);
        $patch = $body;
        unset($patch['_id'], $patch['id']);
        $updated = JsonStore::updateById('items', $id, $patch);
        if (!$updated) jsonError('Item not found', 404);
        jsonSuccess($updated);
    }

    if ($method === 'DELETE') {
        $id = (string)($_GET['id'] ?? $_GET['_id'] ?? '');
        if (!$id) jsonError('Item ID required', 400);
        JsonStore::deleteById('items', $id);
        jsonSuccess(['deleted' => true]);
    }

    jsonError('Method not allowed', 405);
}

function handleGenericCrud(string $collection, bool $companyScoped = true): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    $method = $_SERVER['REQUEST_METHOD'];

    if ($method === 'GET') {
        $companyId = (string)($_GET['companyId'] ?? 'ALL');
        $rows = JsonStore::find($collection, function ($r) use ($companyScoped, $companyId) {
            if (!$companyScoped || $companyId === 'ALL' || !$companyId) return true;
            return (string)($r['companyId'] ?? '') === $companyId || empty($r['companyId']);
        });
        usort($rows, fn($a, $b) => strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? '')));
        jsonSuccess($rows);
    }

    if ($method === 'POST') {
        $body = getJsonBody();
        $created = JsonStore::insert($collection, $body);
        jsonSuccess($created, 201);
    }

    if ($method === 'PUT' || $method === 'PATCH') {
        $body = getJsonBody();
        $id = (string)($body['_id'] ?? $body['id'] ?? '');
        if (!$id) jsonError('ID required', 400);
        $patch = $body;
        unset($patch['_id'], $patch['id']);
        $updated = JsonStore::updateById($collection, $id, $patch);
        if (!$updated) jsonError('Record not found', 404);
        jsonSuccess($updated);
    }

    if ($method === 'DELETE') {
        $id = (string)($_GET['id'] ?? $_GET['_id'] ?? '');
        if (!$id) jsonError('ID required', 400);
        JsonStore::deleteById($collection, $id);
        jsonSuccess(['deleted' => true]);
    }

    jsonError('Method not allowed', 405);
}
