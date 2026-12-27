<?php

function handleQuotations(): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    $method = $_SERVER['REQUEST_METHOD'];

    if ($method === 'GET') {
        $companyId = (string)($_GET['companyId'] ?? '');
        $action = (string)($_GET['action'] ?? '');
        $id = (string)($_GET['id'] ?? $_GET['_id'] ?? '');
        $search = trim((string)($_GET['search'] ?? ''));

        if ($id) {
            $q = JsonStore::findById('quotations', $id);
            if (!$q) jsonError('Quotation not found', 404);
            jsonSuccess($q);
        }

        if (!$companyId) jsonError('companyId parameter is required', 400);
        if (!hasCompanyAccess($auth, $companyId)) jsonError('Forbidden', 403);

        if ($action === 'next-number') {
            $company = JsonStore::findById('companies', $companyId);
            $prefix = $company['prefixes']['quotation'] ?? 'QT-';
            $max = ((int)($company['startingNumbers']['quotation'] ?? 1001)) - 1;
            foreach (JsonStore::all('quotations') as $q) {
                if ((string)($q['companyId'] ?? '') !== $companyId) continue;
                $n = extractTrailingNumber($q['quotationNumber'] ?? '');
                if ($n > $max) $max = $n;
            }
            $next = $max + 1;
            $num = $prefix . ($next < 1000 ? str_pad((string)$next, 4, '0', STR_PAD_LEFT) : (string)$next);
            jsonSuccess(['quotationNumber' => $num]);
        }

        $list = JsonStore::find('quotations', function ($q) use ($companyId, $search) {
            if ($companyId !== 'ALL' && (string)($q['companyId'] ?? '') !== $companyId) return false;
            if (!$search) return true;
            return matchesRegexI($q['quotationNumber'] ?? '', $search)
                || matchesRegexI($q['customerName'] ?? '', $search)
                || matchesRegexI($q['customerId'] ?? '', $search)
                || matchesRegexI($q['bookingReference'] ?? '', $search)
                || matchesRegexI($q['subject'] ?? '', $search);
        });

        usort($list, function ($a, $b) {
            $na = extractTrailingNumber($a['quotationNumber'] ?? '');
            $nb = extractTrailingNumber($b['quotationNumber'] ?? '');
            if ($na !== $nb) return $nb <=> $na;
            return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
        });

        jsonSuccess($list);
    }

    if ($method === 'POST') {
        $body = getJsonBody();
        $companyId = (string)($body['companyId'] ?? '');
        if (!$companyId) jsonError('companyId is required', 400);
        if (!hasCompanyAccess($auth, $companyId)) jsonError('Forbidden', 403);

        $qNum = trim((string)($body['quotationNumber'] ?? ''));
        if (!$qNum) {
            $company = JsonStore::findById('companies', $companyId);
            $prefix = $company['prefixes']['quotation'] ?? 'QT-';
            $max = ((int)($company['startingNumbers']['quotation'] ?? 1001)) - 1;
            foreach (JsonStore::all('quotations') as $q) {
                if ((string)($q['companyId'] ?? '') !== $companyId) continue;
                $n = extractTrailingNumber($q['quotationNumber'] ?? '');
                if ($n > $max) $max = $n;
            }
            $next = $max + 1;
            $qNum = $prefix . ($next < 1000 ? str_pad((string)$next, 4, '0', STR_PAD_LEFT) : (string)$next);
        }

        $body['quotationNumber'] = $qNum;
        $body['createdBy'] = $auth['userId'];
        $created = JsonStore::insert('quotations', $body);
        recordAuditLog([
            'userId' => $auth['userId'],
            'userName' => $auth['email'] ?? '',
            'companyId' => $companyId,
            'action' => 'CREATE_QUOTATION',
            'module' => 'QUOTATIONS',
            'recordId' => $created['_id'],
            'newValues' => ['quotationNumber' => $qNum],
        ]);
        jsonSuccess($created, 201);
    }

    if ($method === 'PUT') {
        $body = getJsonBody();
        $id = (string)($body['_id'] ?? $body['id'] ?? '');
        if (!$id) jsonError('Quotation ID required', 400);
        $existing = JsonStore::findById('quotations', $id);
        if (!$existing) jsonError('Quotation not found', 404);
        if (!hasCompanyAccess($auth, (string)($existing['companyId'] ?? ''))) jsonError('Forbidden', 403);
        $patch = $body;
        unset($patch['_id'], $patch['id']);
        $updated = JsonStore::updateById('quotations', $id, $patch);
        jsonSuccess($updated);
    }

    if ($method === 'DELETE') {
        $id = (string)($_GET['id'] ?? $_GET['_id'] ?? '');
        if (!$id) jsonError('Quotation ID required', 400);
        $existing = JsonStore::findById('quotations', $id);
        if (!$existing) jsonError('Quotation not found', 404);
        if (!hasCompanyAccess($auth, (string)($existing['companyId'] ?? ''))) jsonError('Forbidden', 403);
        JsonStore::deleteById('quotations', $id);
        jsonSuccess(['deleted' => true]);
    }

    jsonError('Method not allowed', 405);
}

function handleConvertQuotation(string $quotationId): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);

    $quotation = JsonStore::findById('quotations', $quotationId);
    if (!$quotation) jsonError('Quotation not found', 404);
    if (!hasCompanyAccess($auth, (string)($quotation['companyId'] ?? ''))) jsonError('Forbidden', 403);
    if (in_array($quotation['status'] ?? '', ['CONVERTED', 'INVOICED'], true)) {
        jsonError('Quotation has already been converted to an invoice.', 400);
    }

    $body = getJsonBody();
    $rawNum = trim((string)($body['invoiceNumber'] ?? ''));
    $targetCompanyId = trim((string)($body['targetCompanyId'] ?? '')) ?: (string)$quotation['companyId'];
    $company = JsonStore::findById('companies', $targetCompanyId);
    if (!$company) jsonError('Company not found', 404);

    $prefix = getCompanyInvoicePrefix($company);
    if (!$rawNum) {
        $max = ((int)($company['startingNumbers']['invoice'] ?? 1001)) - 1;
        foreach (JsonStore::all('invoices') as $inv) {
            if ((string)($inv['companyId'] ?? '') !== $targetCompanyId) continue;
            $n = extractTrailingNumber($inv['invoiceNumber'] ?? '');
            if ($n > $max) $max = $n;
        }
        $next = $max + 1;
        $invoiceNumber = $prefix . ($next < 1000 ? str_pad((string)$next, 4, '0', STR_PAD_LEFT) : (string)$next);
    } else {
        $clean = preg_replace('/^(' . preg_quote($prefix, '/') . '|SV|SVE|DK|IT|LK|SE-INV|DK-INV|IT-INV|LK-INV|INV)[-_ ]*/i', '', $rawNum);
        $invoiceNumber = $prefix . trim($clean);
    }

    if (JsonStore::findOne('invoices', fn($i) => (string)($i['companyId'] ?? '') === $targetCompanyId && (string)($i['invoiceNumber'] ?? '') === $invoiceNumber)) {
        jsonError("Invoice number \"{$invoiceNumber}\" already exists.", 400);
    }

    $invoiceDate = date('Y-m-d');
    $dueDate = date('Y-m-d', strtotime('+14 days'));
    $items = array_map(function ($item) {
        return [
            'airlineName' => $item['airlineName'] ?? '',
            'flightNumber' => $item['flightNumber'] ?? '',
            'airlineCode' => $item['airlineCode'] ?? '',
            'imageUrl' => $item['imageUrl'] ?? ($item['logoUrl'] ?? ''),
            'passengerName' => $item['passengerName'] ?? 'Passenger',
            'route' => $item['route'] ?? ($item['description'] ?? 'Flight Booking'),
            'description' => $item['description'] ?? '',
            'baggage' => $item['baggage'] ?? '',
            'inclusions' => $item['inclusions'] ?? '',
            'quantity' => (float)($item['quantity'] ?? 1),
            'rate' => (float)($item['rate'] ?? 0),
            'unitPrice' => (float)($item['rate'] ?? $item['baseFare'] ?? $item['total'] ?? 0),
            'discount' => (float)($item['discount'] ?? 0),
            'tax' => (float)($item['taxes'] ?? 0),
            'total' => (float)($item['total'] ?? 0),
            'vendorCost' => (float)($item['vendorCost'] ?? 0),
            'profit' => (float)($item['profit'] ?? 0),
        ];
    }, $quotation['items'] ?? []);

    $totalAmount = (float)($quotation['totalAmount'] ?? 0);
    $isQuotePaid = ($quotation['quotePaymentStatus'] ?? '') === 'PAID';
    $rawRef = trim((string)($quotation['bookingReference'] ?? $quotation['pnr'] ?? $quotation['referenceNumber'] ?? ($quotation['items'][0]['pnr'] ?? '')));
    $bookingRef = (!$rawRef || $rawRef === '-') ? 'HOLD' : $rawRef;

    $invoice = JsonStore::insert('invoices', [
        'invoiceNumber' => $invoiceNumber,
        'companyId' => $targetCompanyId,
        'financialYearId' => $quotation['financialYearId'] ?? '',
        'customerId' => $quotation['customerId'] ?? '',
        'customerName' => $quotation['customerName'] ?? '',
        'customerEmail' => $quotation['customerEmail'] ?? '',
        'customerMobile' => $quotation['customerMobile'] ?? '',
        'quotationId' => (string)$quotation['_id'],
        'subject' => $quotation['subject'] ?? '',
        'salesperson' => $quotation['salesperson'] ?? '',
        'bookingReference' => $bookingRef,
        'invoiceDate' => $invoiceDate,
        'dueDate' => $dueDate,
        'currency' => $quotation['currency'] ?? ($company['defaultCurrency'] ?? 'SEK'),
        'exchangeRate' => (float)($quotation['exchangeRate'] ?? 1),
        'subtotal' => (float)($quotation['subtotal'] ?? $totalAmount),
        'taxAmount' => (float)($quotation['taxAmount'] ?? 0),
        'totalAmount' => $totalAmount,
        'paidAmount' => $isQuotePaid ? $totalAmount : 0,
        'outstandingAmount' => $isQuotePaid ? 0 : $totalAmount,
        'paymentStatus' => $isQuotePaid ? 'PAID' : 'UNPAID',
        'items' => $items,
        'notes' => $quotation['notes'] ?? '',
        'createdBy' => $auth['userId'],
    ]);

    JsonStore::updateById('quotations', (string)$quotation['_id'], [
        'status' => 'CONVERTED',
        'convertedInvoiceId' => (string)$invoice['_id'],
        'convertedInvoiceNumber' => $invoiceNumber,
    ]);

    jsonSuccess(['invoice' => $invoice, 'quotationId' => $quotation['_id']], 201);
}

function handleInvoices(): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    $method = $_SERVER['REQUEST_METHOD'];

    if ($method === 'GET') {
        $companyId = (string)($_GET['companyId'] ?? '');
        $action = (string)($_GET['action'] ?? '');
        $id = (string)($_GET['id'] ?? $_GET['_id'] ?? '');
        $search = trim((string)($_GET['search'] ?? ''));
        $pnr = trim((string)($_GET['pnr'] ?? ''));

        if ($id) {
            $inv = JsonStore::findById('invoices', $id);
            if (!$inv) jsonError('Invoice not found', 404);
            jsonSuccess($inv);
        }

        if (!$companyId) jsonError('companyId parameter is required', 400);
        if (!hasCompanyAccess($auth, $companyId)) jsonError('Forbidden', 403);

        if ($action === 'next-number') {
            $company = JsonStore::findById('companies', $companyId);
            $prefix = getCompanyInvoicePrefix($company);
            $max = ((int)($company['startingNumbers']['invoice'] ?? 1001)) - 1;
            foreach (JsonStore::all('invoices') as $inv) {
                if ((string)($inv['companyId'] ?? '') !== $companyId) continue;
                $n = extractTrailingNumber($inv['invoiceNumber'] ?? '');
                if ($n > $max) $max = $n;
            }
            $next = $max + 1;
            $num = $prefix . ($next < 1000 ? str_pad((string)$next, 4, '0', STR_PAD_LEFT) : (string)$next);
            jsonSuccess(['invoiceNumber' => $num]);
        }

        $list = JsonStore::find('invoices', function ($inv) use ($companyId, $search, $pnr) {
            if ($companyId !== 'ALL' && (string)($inv['companyId'] ?? '') !== $companyId) return false;
            if ($pnr && !matchesRegexI($inv['bookingReference'] ?? '', $pnr)) return false;
            if (!$search) return true;
            return matchesRegexI($inv['invoiceNumber'] ?? '', $search)
                || matchesRegexI($inv['customerName'] ?? '', $search)
                || matchesRegexI($inv['customerId'] ?? '', $search)
                || matchesRegexI($inv['bookingReference'] ?? '', $search)
                || matchesRegexI($inv['subject'] ?? '', $search);
        });

        usort($list, function ($a, $b) {
            $na = extractTrailingNumber($a['invoiceNumber'] ?? '');
            $nb = extractTrailingNumber($b['invoiceNumber'] ?? '');
            if ($na !== $nb) return $nb <=> $na;
            return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
        });

        jsonSuccess($list);
    }

    if ($method === 'POST') {
        $body = getJsonBody();
        $companyId = (string)($body['companyId'] ?? '');
        if (!$companyId) jsonError('companyId is required', 400);
        if (!hasCompanyAccess($auth, $companyId)) jsonError('Forbidden', 403);

        $company = JsonStore::findById('companies', $companyId);
        $prefix = getCompanyInvoicePrefix($company);
        $invNum = trim((string)($body['invoiceNumber'] ?? ''));
        if (!$invNum) {
            $max = ((int)($company['startingNumbers']['invoice'] ?? 1001)) - 1;
            foreach (JsonStore::all('invoices') as $inv) {
                if ((string)($inv['companyId'] ?? '') !== $companyId) continue;
                $n = extractTrailingNumber($inv['invoiceNumber'] ?? '');
                if ($n > $max) $max = $n;
            }
            $next = $max + 1;
            $invNum = $prefix . ($next < 1000 ? str_pad((string)$next, 4, '0', STR_PAD_LEFT) : (string)$next);
        }
        $body['invoiceNumber'] = $invNum;
        $body['createdBy'] = $auth['userId'];
        if (!isset($body['outstandingAmount'])) {
            $body['outstandingAmount'] = max(0, (float)($body['totalAmount'] ?? 0) - (float)($body['paidAmount'] ?? 0));
        }
        $created = JsonStore::insert('invoices', $body);
        recordAuditLog([
            'userId' => $auth['userId'],
            'userName' => $auth['email'] ?? '',
            'companyId' => $companyId,
            'action' => 'CREATE_INVOICE',
            'module' => 'INVOICES',
            'recordId' => $created['_id'],
            'newValues' => ['invoiceNumber' => $invNum],
        ]);
        jsonSuccess($created, 201);
    }

    if ($method === 'PUT') {
        $body = getJsonBody();
        $id = (string)($body['id'] ?? $body['_id'] ?? '');
        if (!$id) jsonError('Invoice ID required', 400);
        $invoice = JsonStore::findById('invoices', $id);
        if (!$invoice) jsonError('Invoice not found', 404);
        if (!hasCompanyAccess($auth, (string)($invoice['companyId'] ?? ''))) jsonError('Forbidden', 403);

        // Handle Vendor Cost Payment / Bill generation
        if (isset($body['vendorCostItems']) || isset($body['vendorCostVendorId']) || isset($body['vendorCostAmount'])) {
            $existingVendorItems = is_array($invoice['vendorCostItems'] ?? null) ? $invoice['vendorCostItems'] : [];
            $incomingItems = is_array($body['vendorCostItems'] ?? null) ? $body['vendorCostItems'] : [];
            $effectiveDate = (string)($body['vendorCostDate'] ?? date('Y-m-d'));
            $isDraftBill = !empty($body['vendorCostDraft']);
            $company = JsonStore::findById('companies', (string)$invoice['companyId']);
            $billCurrency = (string)($body['vendorCostCurrency'] ?? ($company['defaultCurrency'] ?? ($invoice['currency'] ?? 'SEK')));
            $resolvedPayMethod = (string)($body['vendorCostPaymentMethod'] ?? 'TRUSTLY_PAYMENT');
            $finalNote = (string)($body['vendorCostNote'] ?? '');

            $merged = array_merge($existingVendorItems, array_map(function ($it) use ($effectiveDate, $billCurrency, $finalNote) {
                return [
                    'itemIndex' => (int)($it['itemIndex'] ?? 0),
                    'itemName' => $it['itemName'] ?? '',
                    'description' => trim((string)($it['description'] ?? '')),
                    'vendorId' => $it['vendorId'] ?? '',
                    'vendorName' => $it['vendorName'] ?? 'Vendor',
                    'amount' => (float)($it['amount'] ?? 0),
                    'currency' => $billCurrency,
                    'date' => $effectiveDate,
                    'note' => $finalNote,
                ];
            }, $incomingItems));

            $totalItemsCount = is_array($invoice['items'] ?? null) ? count($invoice['items']) : 0;
            $paidIndices = array_unique(array_map(fn($x) => (int)($x['itemIndex'] ?? 0), $merged));
            $allItemsPaid = !$isDraftBill && $totalItemsCount > 0 && count($paidIndices) >= $totalItemsCount;
            $totalPaidCost = count($merged) > 0
                ? array_reduce($merged, fn($s, $it) => $s + (float)($it['amount'] ?? 0), 0.0)
                : (float)($body['vendorCostAmount'] ?? 0);

            $updated = JsonStore::updateById('invoices', $id, [
                'vendorCostVendorId' => $body['vendorCostVendorId'] ?? ($invoice['vendorCostVendorId'] ?? ''),
                'vendorCostAmount' => $totalPaidCost,
                'vendorCostDate' => $effectiveDate,
                'vendorCostItems' => $merged,
                'vendorCostPaid' => $allItemsPaid,
                'vendorCostNote' => $finalNote,
            ]);

            // Group incoming items by vendorId -> create separate Bills
            $cleanInvNum = preg_replace('/-\d+$/', '', trim((string)($invoice['invoiceNumber'] ?? '')));
            $existingBillCount = count(JsonStore::find('bills', fn($b) => (string)($b['companyId'] ?? '') === (string)$invoice['companyId'] && preg_match('/^' . preg_quote($cleanInvNum, '/') . '(-\d+)?$/', (string)($b['orderNumber'] ?? ''))));

            $groups = [];
            foreach ($incomingItems as $it) {
                $vId = trim((string)($it['vendorId'] ?? $body['vendorCostVendorId'] ?? ''));
                if (!$vId) continue;
                if (!isset($groups[$vId])) {
                    $vDoc = JsonStore::findById('vendors', $vId);
                    $vName = trim((string)($it['vendorName'] ?? ($vDoc['vendorName'] ?? ($vDoc['displayName'] ?? 'Vendor'))));
                    $groups[$vId] = ['vId' => $vId, 'vName' => $vName, 'items' => [], 'amount' => 0.0];
                }
                $amt = (float)($it['amount'] ?? 0);
                $groups[$vId]['items'][] = [
                    'itemName' => $it['itemName'] ?? 'Flight Ticket',
                    'description' => trim((string)($it['description'] ?? '')),
                    'quantity' => 1,
                    'unitPrice' => $amt,
                    'total' => $amt,
                ];
                $groups[$vId]['amount'] += $amt;
            }

            $gIdx = 0;
            foreach ($groups as $grp) {
                $seqIndex = $existingBillCount + $gIdx;
                $orderRef = $seqIndex === 0 ? $cleanInvNum : "{$cleanInvNum}-{$seqIndex}";
                $billNum = trim((string)($body['vendorBillNumber'] ?? '')) ?: $orderRef;
                $savedBill = JsonStore::insert('bills', [
                    'billNumber' => $billNum,
                    'vendorId' => $grp['vId'],
                    'vendorName' => $grp['vName'],
                    'companyId' => $invoice['companyId'],
                    'financialYearId' => $invoice['financialYearId'] ?? '',
                    'billDate' => $effectiveDate,
                    'dueDate' => $effectiveDate,
                    'orderNumber' => $orderRef,
                    'bookingReference' => $invoice['bookingReference'] ?? '',
                    'currency' => $billCurrency,
                    'items' => $grp['items'],
                    'subtotal' => $grp['amount'],
                    'taxAmount' => 0,
                    'totalAmount' => $grp['amount'],
                    'paidAmount' => $isDraftBill ? 0 : $grp['amount'],
                    'status' => $isDraftBill ? 'DRAFT' : 'PAID',
                    'paymentMethod' => $resolvedPayMethod,
                    'notes' => $finalNote,
                ]);
                if (!$isDraftBill) {
                    JsonStore::insert('payments', [
                        'companyId' => $invoice['companyId'],
                        'financialYearId' => $invoice['financialYearId'] ?? 'DEFAULT',
                        'paymentNumber' => 'VPAY' . substr((string)time(), -6) . ($gIdx + 1),
                        'entityType' => 'VENDOR',
                        'entityId' => $grp['vId'],
                        'entityName' => $grp['vName'],
                        'invoiceId' => (string)$savedBill['_id'],
                        'paymentDate' => $effectiveDate,
                        'amount' => $grp['amount'],
                        'currency' => $billCurrency,
                        'exchangeRate' => 1,
                        'baseCurrency' => $billCurrency,
                        'baseAmount' => $grp['amount'],
                        'paymentMethod' => $resolvedPayMethod,
                        'referenceNumber' => $billNum,
                        'notes' => $finalNote,
                        'createdBy' => $auth['userId'],
                    ]);
                }
                $gIdx++;
            }

            jsonSuccess(['invoice' => $updated]);
        }

        $patch = $body;
        unset($patch['id'], $patch['_id']);
        $updated = JsonStore::updateById('invoices', $id, $patch);
        jsonSuccess(['invoice' => $updated]);
    }

    if ($method === 'DELETE') {
        if (($auth['role'] ?? '') !== 'SUPER_ADMIN') {
            jsonError('Forbidden: Only Super Admin can delete invoices.', 403);
        }
        $id = (string)($_GET['id'] ?? $_GET['_id'] ?? '');
        if (!$id) jsonError('Invoice ID required', 400);
        JsonStore::deleteById('invoices', $id);
        jsonSuccess(['deleted' => true]);
    }

    jsonError('Method not allowed', 405);
}

function handleBills(): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    $method = $_SERVER['REQUEST_METHOD'];

    if ($method === 'GET') {
        $companyId = (string)($_GET['companyId'] ?? '');
        $id = (string)($_GET['id'] ?? $_GET['_id'] ?? '');
        if ($id) {
            $b = JsonStore::findById('bills', $id);
            if (!$b) jsonError('Bill not found', 404);
            $b['payments'] = JsonStore::find('payments', fn($p) => ($p['entityType'] ?? '') === 'VENDOR' && (string)($p['invoiceId'] ?? '') === $id);
            jsonSuccess($b);
        }
        if (!$companyId) jsonError('companyId parameter is required', 400);
        if (!hasCompanyAccess($auth, $companyId)) jsonError('Forbidden', 403);

        $bills = JsonStore::find('bills', fn($b) => $companyId === 'ALL' || (string)($b['companyId'] ?? '') === $companyId);
        $payments = JsonStore::find('payments', fn($p) => ($p['entityType'] ?? '') === 'VENDOR' && ($companyId === 'ALL' || (string)($p['companyId'] ?? '') === $companyId));
        $payMap = [];
        foreach ($payments as $p) {
            $bid = (string)($p['invoiceId'] ?? '');
            if ($bid) $payMap[$bid][] = $p;
        }
        foreach ($bills as $i => $b) {
            $bills[$i]['payments'] = $payMap[(string)$b['_id']] ?? [];
        }
        usort($bills, fn($a, $b) => strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? '')));
        jsonSuccess($bills);
    }

    if ($method === 'POST') {
        $body = getJsonBody();
        $companyId = (string)($body['companyId'] ?? '');
        if (!$companyId) jsonError('companyId is required', 400);
        $created = JsonStore::insert('bills', $body);
        jsonSuccess($created, 201);
    }

    if ($method === 'PUT') {
        $body = getJsonBody();
        $id = (string)($body['_id'] ?? $body['id'] ?? '');
        if (!$id) jsonError('Bill ID required', 400);
        $existing = JsonStore::findById('bills', $id);
        if (!$existing) jsonError('Bill not found', 404);

        // Recording a split/partial vendor payment on a bill
        if (isset($body['recordPayment']) && is_array($body['recordPayment'])) {
            $rp = $body['recordPayment'];
            $amt = (float)($rp['amount'] ?? 0);
            $total = (float)($existing['totalAmount'] ?? 0);
            $prevPaid = (float)($existing['paidAmount'] ?? 0);
            $newPaid = min($total, $prevPaid + $amt);
            $newStatus = $newPaid >= $total - 0.01 ? 'PAID' : ($newPaid > 0 ? 'OPEN' : ($existing['status'] ?? 'OPEN'));
            $payDate = (string)($rp['paymentDate'] ?? date('Y-m-d'));
            $payMethod = (string)($rp['paymentMethod'] ?? 'TRUSTLY_PAYMENT');

            JsonStore::insert('payments', [
                'companyId' => $existing['companyId'],
                'financialYearId' => $existing['financialYearId'] ?? 'DEFAULT',
                'paymentNumber' => 'VPAY' . substr((string)time(), -6),
                'entityType' => 'VENDOR',
                'entityId' => $existing['vendorId'] ?? '',
                'entityName' => $existing['vendorName'] ?? 'Vendor',
                'invoiceId' => $id,
                'paymentDate' => $payDate,
                'amount' => $amt,
                'currency' => $existing['currency'] ?? 'SEK',
                'exchangeRate' => 1,
                'baseCurrency' => $existing['currency'] ?? 'SEK',
                'baseAmount' => $amt,
                'paymentMethod' => $payMethod,
                'referenceNumber' => $rp['referenceNumber'] ?? ($existing['billNumber'] ?? ''),
                'notes' => $rp['notes'] ?? '',
                'createdBy' => $auth['userId'],
            ]);

            $updated = JsonStore::updateById('bills', $id, [
                'paidAmount' => $newPaid,
                'status' => $newStatus,
                'paymentMethod' => $payMethod,
            ]);
            $updated['payments'] = JsonStore::find('payments', fn($p) => ($p['entityType'] ?? '') === 'VENDOR' && (string)($p['invoiceId'] ?? '') === $id);
            jsonSuccess($updated);
        }

        $patch = $body;
        unset($patch['_id'], $patch['id']);
        $updated = JsonStore::updateById('bills', $id, $patch);
        $updated['payments'] = JsonStore::find('payments', fn($p) => ($p['entityType'] ?? '') === 'VENDOR' && (string)($p['invoiceId'] ?? '') === $id);
        jsonSuccess($updated);
    }

    if ($method === 'DELETE') {
        $id = (string)($_GET['id'] ?? $_GET['_id'] ?? '');
        if (!$id) jsonError('Bill ID required', 400);
        $bill = JsonStore::findById('bills', $id);
        if ($bill) {
            // Undo linked invoice vendorCostItems so user can re-enter vendor cost on the invoice
            $orderNum = preg_replace('/-\d+$/', '', trim((string)($bill['orderNumber'] ?? '')));
            if ($orderNum) {
                $inv = JsonStore::findOne('invoices', fn($i) => (string)($i['companyId'] ?? '') === (string)($bill['companyId'] ?? '') && (string)($i['invoiceNumber'] ?? '') === $orderNum);
                if ($inv && is_array($inv['vendorCostItems'] ?? null)) {
                    $vId = (string)($bill['vendorId'] ?? '');
                    $remaining = array_values(array_filter($inv['vendorCostItems'], fn($it) => (string)($it['vendorId'] ?? '') !== $vId));
                    $newTotal = array_reduce($remaining, fn($s, $it) => $s + (float)($it['amount'] ?? 0), 0.0);
                    JsonStore::updateById('invoices', (string)$inv['_id'], [
                        'vendorCostItems' => $remaining,
                        'vendorCostAmount' => $newTotal,
                        'vendorCostPaid' => false,
                    ]);
                }
            }
            JsonStore::deleteMany('payments', fn($p) => ($p['entityType'] ?? '') === 'VENDOR' && (string)($p['invoiceId'] ?? '') === $id);
            JsonStore::deleteById('bills', $id);
        }
        jsonSuccess(['deleted' => true]);
    }

    jsonError('Method not allowed', 405);
}

function handlePayments(): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    $method = $_SERVER['REQUEST_METHOD'];

    if ($method === 'GET') {
        $companyId = (string)($_GET['companyId'] ?? '');
        if (!$companyId) jsonError('companyId parameter is required', 400);
        if (!hasCompanyAccess($auth, $companyId)) jsonError('Forbidden', 403);
        $list = JsonStore::find('payments', fn($p) => $companyId === 'ALL' || (string)($p['companyId'] ?? '') === $companyId);
        usort($list, fn($a, $b) => strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? '')));
        jsonSuccess($list);
    }

    if ($method === 'POST') {
        $body = getJsonBody();
        $companyId = (string)($body['companyId'] ?? '');
        $amount = (float)($body['amount'] ?? 0);
        if (!$companyId || $amount <= 0) jsonError('Missing required payment fields', 400);

        $company = JsonStore::findById('companies', $companyId);
        $prefix = $company['prefixes']['payment'] ?? 'PAY';
        $max = ((int)($company['startingNumbers']['payment'] ?? 1001)) - 1;
        foreach (JsonStore::all('payments') as $p) {
            if ((string)($p['companyId'] ?? '') !== $companyId) continue;
            $n = extractTrailingNumber($p['paymentNumber'] ?? '');
            if ($n > $max) $max = $n;
        }
        $paymentNumber = $prefix . ($max + 1);

        $invoiceId = (string)($body['invoiceId'] ?? '');
        if ($invoiceId && ($body['entityType'] ?? 'CUSTOMER') === 'CUSTOMER') {
            $inv = JsonStore::findById('invoices', $invoiceId);
            if ($inv) {
                $paid = round((float)($inv['paidAmount'] ?? 0) + $amount, 2);
                $total = (float)($inv['totalAmount'] ?? 0);
                $out = max(0, round($total - $paid, 2));
                $status = $out <= 0.01 ? 'PAID' : 'PARTLY_PAID';
                JsonStore::updateById('invoices', $invoiceId, [
                    'paidAmount' => $paid,
                    'outstandingAmount' => $out,
                    'paymentStatus' => $status,
                ]);
            }
        }

        $created = JsonStore::insert('payments', array_merge($body, [
            'paymentNumber' => $paymentNumber,
            'createdBy' => $auth['userId'],
        ]));
        jsonSuccess($created, 201);
    }

    if ($method === 'DELETE') {
        if (($auth['role'] ?? '') !== 'SUPER_ADMIN') jsonError('Super Admin required', 403);
        $id = (string)($_GET['id'] ?? $_GET['_id'] ?? '');
        if (!$id) jsonError('Payment ID required', 400);
        $p = JsonStore::findById('payments', $id);
        if ($p && !empty($p['invoiceId']) && ($p['entityType'] ?? 'CUSTOMER') === 'CUSTOMER') {
            $inv = JsonStore::findById('invoices', (string)$p['invoiceId']);
            if ($inv) {
                $paid = max(0, round((float)($inv['paidAmount'] ?? 0) - (float)($p['amount'] ?? 0), 2));
                $total = (float)($inv['totalAmount'] ?? 0);
                $out = max(0, round($total - $paid, 2));
                $status = $paid <= 0 ? 'UNPAID' : ($out <= 0.01 ? 'PAID' : 'PARTLY_PAID');
                JsonStore::updateById('invoices', (string)$inv['_id'], [
                    'paidAmount' => $paid,
                    'outstandingAmount' => $out,
                    'paymentStatus' => $status,
                ]);
            }
        }
        JsonStore::deleteById('payments', $id);
        jsonSuccess(['deleted' => true]);
    }

    jsonError('Method not allowed', 405);
}

function handleCreditNotes(): void {
    handleGenericCrud('creditnotes', true);
}

function handleRefundNotes(): void {
    handleGenericCrud('refundnotes', true);
}
