<?php

function handleReports(): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);

    $companyId = (string)($_GET['companyId'] ?? '');
    $reportType = (string)($_GET['type'] ?? 'overview');
    $fyId = (string)($_GET['financialYearId'] ?? '');
    $startDate = (string)($_GET['startDate'] ?? '');
    $endDate = (string)($_GET['endDate'] ?? '');

    if (!$companyId) jsonError('companyId parameter is required', 400);
    if (!hasCompanyAccess($auth, $companyId)) jsonError('Forbidden', 403);

    $company = JsonStore::findById('companies', $companyId);
    if (!$company) jsonError('Company not found', 404);
    $baseCurrency = (string)($company['defaultCurrency'] ?? 'SEK');

    $inDateRange = function ($dateVal) use ($startDate, $endDate): bool {
        if (!$startDate && !$endDate) return true;
        if (!$dateVal) return false;
        $str = is_string($dateVal) ? substr($dateVal, 0, 10) : '';
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $str)) return false;
        if ($startDate && $str < $startDate) return false;
        if ($endDate && $str > $endDate) return false;
        return true;
    };

    $matchesCompFy = function ($doc) use ($companyId, $fyId): bool {
        if ((string)($doc['companyId'] ?? '') !== $companyId) return false;
        if ($fyId && $fyId !== 'ALL' && !empty($doc['financialYearId']) && (string)$doc['financialYearId'] !== $fyId) {
            return false;
        }
        return true;
    };

    $invInBase = function ($inv, string $field) use ($baseCurrency): float {
        if (!$inv) return 0.0;
        if (($inv['currency'] ?? '') === $baseCurrency) return (float)($inv[$field] ?? 0);
        $rate = (float)($inv['exchangeRate'] ?? 1);
        if ($rate != 1.0) return round((float)($inv[$field] ?? 0) * $rate, 2);
        $baseMap = [
            'totalAmount' => 'baseTotalAmount',
            'outstandingAmount' => 'baseOutstandingAmount',
            'paidAmount' => 'basePaidAmount',
        ];
        $bf = $baseMap[$field] ?? '';
        if ($bf && (float)($inv[$bf] ?? 0) > 0) return (float)$inv[$bf];
        return (float)($inv[$field] ?? 0);
    };

    if ($reportType === 'dashboard' || $reportType === 'overview') {
        $todayStr = date('Y-m-d');
        $monthStart = date('Y-m-01');
        $invoices = JsonStore::find('invoices', fn($i) => $matchesCompFy($i) && ($i['paymentStatus'] ?? '') !== 'CANCELLED');
        $payments = JsonStore::find('payments', $matchesCompFy);
        $creditNotes = JsonStore::find('creditnotes', fn($c) => $matchesCompFy($c) && ($c['status'] ?? '') !== 'CANCELLED');
        $refundNotes = JsonStore::find('refundnotes', fn($r) => $matchesCompFy($r) && ($r['status'] ?? '') !== 'CANCELLED');
        $tickets = JsonStore::find('tickets', fn($t) => $matchesCompFy($t) && ($t['status'] ?? '') !== 'CANCELLED');
        $expenses = JsonStore::find('expenses', $matchesCompFy);
        $bills = JsonStore::find('bills', fn($b) => (string)($b['companyId'] ?? '') === $companyId && ($b['status'] ?? '') !== 'VOID');
        $quotations = JsonStore::find('quotations', $matchesCompFy);
        $customersCount = count(JsonStore::find('customers', fn($c) => (string)($c['companyId'] ?? '') === $companyId));
        $vendorsCount = count(JsonStore::find('vendors', fn($v) => (string)($v['companyId'] ?? '') === $companyId));

        $todayInvoices = array_values(array_filter($invoices, fn($i) => ($i['invoiceDate'] ?? '') === $todayStr));
        $monthInvoices = array_values(array_filter($invoices, fn($i) => ($i['invoiceDate'] ?? '') >= $monthStart));

        $sumInv = fn($list, $field) => array_reduce($list, fn($a, $i) => $a + $invInBase($i, $field), 0.0);
        $sumRefund = function ($rList) {
            return array_reduce($rList, fn($a, $r) => $a + (float)($r['netRefundAmount'] ?? $r['refundAmount'] ?? 0), 0.0);
        };
        $cnRefund = function ($cn) {
            $ref = (float)($cn['refundedAmount'] ?? 0);
            if ($ref <= 0 && ($cn['status'] ?? '') === 'REFUNDED') {
                $ref = max(0, (float)($cn['amount'] ?? 0) - (float)($cn['usedAmount'] ?? 0));
            }
            return $ref * (float)($cn['exchangeRate'] ?? 1);
        };
        $sumCn = fn($list) => array_reduce($list, fn($a, $c) => $a + $cnRefund($c), 0.0);

        $todayRefunds = $sumRefund(array_filter($refundNotes, fn($r) => ($r['refundDate'] ?? '') === $todayStr))
            + $sumCn(array_filter($creditNotes, fn($c) => ($c['refundDate'] ?? $c['issueDate'] ?? '') === $todayStr));
        $monthRefunds = $sumRefund(array_filter($refundNotes, fn($r) => ($r['refundDate'] ?? '') >= $monthStart))
            + $sumCn(array_filter($creditNotes, fn($c) => ($c['refundDate'] ?? $c['issueDate'] ?? '') >= $monthStart));
        $totalRefunds = $sumRefund($refundNotes) + $sumCn($creditNotes);

        $todaySales = max(0, $sumInv($todayInvoices, 'totalAmount') - $todayRefunds);
        $monthlySales = max(0, $sumInv($monthInvoices, 'totalAmount') - $monthRefunds);
        $totalRevenue = max(0, $sumInv($invoices, 'totalAmount') - $totalRefunds);

        $totalVendorBills = array_reduce($bills, fn($a, $b) => $a + (float)($b['totalAmount'] ?? 0), 0.0);
        $totalExpOnly = array_reduce($expenses, fn($a, $e) => $a + (float)($e['amount'] ?? 0), 0.0);
        $grossProfit = max(0, $totalRevenue - $totalVendorBills);
        $totalExpenses = $totalExpOnly + $totalVendorBills;
        $netProfit = max(0, $totalRevenue - $totalExpenses);

        $customerOutstanding = $sumInv($invoices, 'outstandingAmount');
        $todayQuotations = count(array_filter($quotations, fn($q) => substr((string)($q['quotationDate'] ?? ''), 0, 10) === $todayStr));
        $pendingQuotations = count(array_filter($quotations, fn($q) => in_array($q['status'] ?? '', ['DRAFT', 'SENT'], true)));

        // Top selling tickets
        $ticketMap = [];
        foreach ($invoices as $inv) {
            foreach ($inv['items'] ?? [] as $it) {
                $label = trim((string)($it['airlineCode'] ?? $it['airlineName'] ?? $it['itemName'] ?? 'Ticket'));
                if (!isset($ticketMap[$label])) $ticketMap[$label] = ['label' => $label, 'count' => 0, 'amount' => 0.0];
                $ticketMap[$label]['count'] += (int)($it['quantity'] ?? 1);
                $ticketMap[$label]['amount'] += (float)($it['total'] ?? 0);
            }
        }
        $topSelling = array_values($ticketMap);
        usort($topSelling, fn($a, $b) => $b['count'] <=> $a['count']);

        // Monthly 6-month trend
        $monthlyChartData = [];
        for ($i = 5; $i >= 0; $i--) {
            $ts = strtotime("-{$i} months");
            $prefix = date('Y-m', $ts);
            $label = date('M', $ts);
            $mRefunds = $sumRefund(array_filter($refundNotes, fn($r) => strpos((string)($r['refundDate'] ?? ''), $prefix) === 0))
                + $sumCn(array_filter($creditNotes, fn($c) => strpos((string)($c['refundDate'] ?? $c['issueDate'] ?? ''), $prefix) === 0));
            $mInvs = array_filter($invoices, fn($inv) => strpos((string)($inv['invoiceDate'] ?? ''), $prefix) === 0);
            $mRev = max(0, $sumInv($mInvs, 'totalAmount') - $mRefunds);
            $mProf = max(0, array_reduce($mInvs, fn($a, $inv) => $a + (float)($inv['profitTotal'] ?? 0), 0.0) - $mRefunds);
            $monthlyChartData[] = ['month' => $label, 'revenue' => $mRev, 'profit' => $mProf];
        }

        $payInBase = function ($p) use ($baseCurrency): float {
            if (($p['currency'] ?? '') === $baseCurrency) return (float)($p['amount'] ?? 0);
            if ((float)($p['baseAmount'] ?? 0) > 0 && (empty($p['baseCurrency']) || $p['baseCurrency'] === $baseCurrency)) {
                return (float)$p['baseAmount'];
            }
            return round((float)($p['amount'] ?? 0) * ((float)($p['exchangeRate'] ?? 1)), 2);
        };

        $negRefunds = array_merge(
            array_map(fn($r) => ['date' => $r['refundDate'] ?? '', 'amount' => -(float)($r['netRefundAmount'] ?? $r['refundAmount'] ?? 0)], $refundNotes),
            array_values(array_filter(array_map(function ($cn) use ($cnRefund) {
                $amt = $cnRefund($cn);
                return $amt > 0 ? ['date' => $cn['refundDate'] ?? ($cn['issueDate'] ?? ''), 'amount' => -$amt] : null;
            }, $creditNotes)))
        );

        $analytics = [
            'accrualIncome' => array_merge(
                array_map(fn($inv) => ['date' => $inv['invoiceDate'] ?? '', 'amount' => $invInBase($inv, 'totalAmount')], $invoices),
                $negRefunds
            ),
            'cashIncome' => array_merge(
                array_map(fn($p) => ['date' => $p['paymentDate'] ?? '', 'amount' => $payInBase($p)], array_values(array_filter($payments, fn($p) => ($p['entityType'] ?? '') === 'CUSTOMER'))),
                $negRefunds
            ),
            'accrualExpenses' => array_merge(
                array_map(fn($e) => ['date' => $e['expenseDate'] ?? '', 'amount' => (float)($e['amount'] ?? 0), 'category' => $e['category'] ?? 'General Expense'], $expenses),
                array_map(fn($b) => ['date' => $b['billDate'] ?? '', 'amount' => (float)($b['totalAmount'] ?? 0), 'category' => strtoupper((string)($b['vendorName'] ?? 'Vendor Bill'))], $bills)
            ),
            'cashExpenses' => array_merge(
                array_map(fn($e) => ['date' => $e['expenseDate'] ?? '', 'amount' => (float)($e['amount'] ?? 0), 'category' => $e['category'] ?? 'General Expense'], $expenses),
                array_map(
                    fn($b) => ['date' => $b['billDate'] ?? '', 'amount' => ($b['status'] ?? '') === 'PAID' ? (float)($b['totalAmount'] ?? 0) : (float)($b['paidAmount'] ?? 0), 'category' => strtoupper((string)($b['vendorName'] ?? 'Vendor Bill'))],
                    array_values(array_filter($bills, fn($b) => ($b['status'] ?? '') === 'PAID' || (float)($b['paidAmount'] ?? 0) > 0))
                )
            ),
        ];

        jsonSuccess([
            'currency' => $baseCurrency,
            'todaySales' => $todaySales,
            'monthlySales' => $monthlySales,
            'yearlySales' => $totalRevenue,
            'totalRevenue' => $totalRevenue,
            'grossProfit' => $grossProfit,
            'totalExpenses' => $totalExpenses,
            'netProfit' => $netProfit,
            'customerOutstanding' => $customerOutstanding,
            'customerOutstandingCurrency' => $baseCurrency,
            'vendorOutstanding' => 0,
            'ticketsSold' => count($tickets),
            'customersCount' => $customersCount,
            'vendorsCount' => $vendorsCount,
            'todayQuotationsCount' => $todayQuotations,
            'pendingQuotations' => $pendingQuotations,
            'refundsCount' => count($refundNotes),
            'creditNotesCount' => count($creditNotes),
            'topSellingTickets' => array_slice($topSelling, 0, 8),
            'recentInvoices' => array_slice(array_reverse($invoices), 0, 5),
            'recentQuotations' => array_slice(array_reverse($quotations), 0, 5),
            'recentPayments' => array_slice(array_reverse($payments), 0, 5),
            'monthlyChartData' => $monthlyChartData,
            'analytics' => $analytics,
        ]);
    }

    if ($reportType === 'pnl') {
        $invoices = array_values(array_filter(JsonStore::all('invoices'), fn($i) => $matchesCompFy($i) && ($i['paymentStatus'] ?? '') !== 'CANCELLED' && $inDateRange($i['invoiceDate'] ?? $i['createdAt'] ?? '')));
        $refundNotes = array_values(array_filter(JsonStore::all('refundnotes'), fn($r) => $matchesCompFy($r) && ($r['status'] ?? '') !== 'CANCELLED' && $inDateRange($r['refundDate'] ?? $r['createdAt'] ?? '')));
        $creditNotes = array_values(array_filter(JsonStore::all('creditnotes'), fn($c) => $matchesCompFy($c) && ($c['status'] ?? '') !== 'CANCELLED' && $inDateRange($c['refundDate'] ?? $c['issueDate'] ?? $c['createdAt'] ?? '')));
        $expenses = array_values(array_filter(JsonStore::all('expenses'), fn($e) => $matchesCompFy($e) && $inDateRange($e['expenseDate'] ?? $e['date'] ?? $e['createdAt'] ?? '')));
        $bills = array_values(array_filter(JsonStore::all('bills'), fn($b) => (string)($b['companyId'] ?? '') === $companyId && ($b['status'] ?? '') !== 'VOID' && $inDateRange($b['billDate'] ?? $b['createdAt'] ?? '')));

        $airEntries = []; $hotelEntries = []; $visaEntries = []; $refundEntries = [];
        $airTotal = 0.0; $hotelTotal = 0.0; $visaTotal = 0.0; $refundIncTotal = 0.0;

        foreach ($invoices as $inv) {
            $rate = (($inv['currency'] ?? '') && $inv['currency'] !== $baseCurrency) ? ((float)($inv['exchangeRate'] ?? 1)) : 1.0;
            $invAir = 0.0;
            $split = false;
            foreach ($inv['items'] ?? [] as $it) {
                $title = trim((string)($it['airlineName'] ?? $it['itemName'] ?? $it['title'] ?? $it['description'] ?? ''));
                $lineAmt = ((float)($it['total'] ?? ((float)($it['unitPrice'] ?? $it['rate'] ?? 0) * (float)($it['quantity'] ?? 1)))) * $rate;
                if (preg_match('/\bhotel\b/i', $title)) {
                    $split = true;
                    $hotelTotal += $lineAmt;
                    $hotelEntries[] = ['_id' => $inv['_id'] . '-h-' . count($hotelEntries), 'refNumber' => str_replace('-', '', (string)($inv['invoiceNumber'] ?? '')), 'date' => $inv['invoiceDate'] ?? '', 'customerName' => $inv['customerName'] ?? 'Customer', 'bookingReference' => $inv['bookingReference'] ?? '-', 'description' => $title, 'status' => $inv['paymentStatus'] ?? 'UNPAID', 'amount' => $lineAmt, 'currency' => $baseCurrency];
                } elseif (preg_match('/\bvisa\b/i', $title)) {
                    $split = true;
                    $visaTotal += $lineAmt;
                    $visaEntries[] = ['_id' => $inv['_id'] . '-v-' . count($visaEntries), 'refNumber' => str_replace('-', '', (string)($inv['invoiceNumber'] ?? '')), 'date' => $inv['invoiceDate'] ?? '', 'customerName' => $inv['customerName'] ?? 'Customer', 'bookingReference' => $inv['bookingReference'] ?? '-', 'description' => $title, 'status' => $inv['paymentStatus'] ?? 'UNPAID', 'amount' => $lineAmt, 'currency' => $baseCurrency];
                } elseif (preg_match('/\brefund\b/i', $title)) {
                    $split = true;
                    $refundIncTotal += $lineAmt;
                    $refundEntries[] = ['_id' => $inv['_id'] . '-r-' . count($refundEntries), 'refNumber' => str_replace('-', '', (string)($inv['invoiceNumber'] ?? '')), 'date' => $inv['invoiceDate'] ?? '', 'customerName' => $inv['customerName'] ?? 'Customer', 'bookingReference' => $inv['bookingReference'] ?? '-', 'description' => $title, 'status' => $inv['paymentStatus'] ?? 'UNPAID', 'amount' => $lineAmt, 'currency' => $baseCurrency];
                } else {
                    $invAir += $lineAmt;
                }
            }
            $airAmt = $split ? $invAir : $invInBase($inv, 'totalAmount');
            if ($airAmt > 0 || !$split) {
                $airTotal += $airAmt;
                $airEntries[] = ['_id' => $inv['_id'], 'refNumber' => str_replace('-', '', (string)($inv['invoiceNumber'] ?? '')), 'date' => $inv['invoiceDate'] ?? '', 'customerName' => $inv['customerName'] ?? 'Customer', 'bookingReference' => $inv['bookingReference'] ?? '-', 'description' => 'Air Ticket Sales', 'status' => $inv['paymentStatus'] ?? 'UNPAID', 'amount' => $airAmt, 'currency' => $baseCurrency, 'items' => $inv['items'] ?? []];
            }
        }

        $totalRevenue = $airTotal + $hotelTotal + $visaTotal + $refundIncTotal;
        $refundCosts = array_reduce($refundNotes, fn($a, $r) => $a + (float)($r['netRefundAmount'] ?? $r['refundAmount'] ?? 0), 0.0)
            + array_reduce($creditNotes, function ($a, $cn) {
                $ref = (float)($cn['refundedAmount'] ?? 0);
                if ($ref <= 0 && ($cn['status'] ?? '') === 'REFUNDED') $ref = max(0, (float)($cn['amount'] ?? 0) - (float)($cn['usedAmount'] ?? 0));
                return $a + $ref * (float)($cn['exchangeRate'] ?? 1);
            }, 0.0);
        $grossProfit = $totalRevenue - $refundCosts;

        $catExp = [];
        $vendorMap = [];
        $totalExp = 0.0;
        foreach ($expenses as $e) {
            $cat = $e['category'] ?? 'Operating Expense';
            $amt = (float)($e['amount'] ?? 0);
            $catExp[$cat] = ($catExp[$cat] ?? 0) + $amt;
            $totalExp += $amt;
        }
        foreach ($bills as $b) {
            $vName = trim((string)($b['vendorName'] ?? 'Vendor'));
            $cat = "Vendor: {$vName}";
            $amt = (float)($b['totalAmount'] ?? 0);
            $paid = ($b['status'] ?? '') === 'PAID' ? $amt : (float)($b['paidAmount'] ?? 0);
            $catExp[$cat] = ($catExp[$cat] ?? 0) + $amt;
            $totalExp += $amt;
            $key = strtoupper($vName);
            if (!isset($vendorMap[$key])) {
                $vendorMap[$key] = ['vendorName' => $vName, 'vendorId' => (string)($b['vendorId'] ?? ''), 'totalAmount' => 0.0, 'paidAmount' => 0.0, 'billCount' => 0, 'bills' => []];
            }
            $vendorMap[$key]['totalAmount'] += $amt;
            $vendorMap[$key]['paidAmount'] += $paid;
            $vendorMap[$key]['billCount'] += 1;
            $vendorMap[$key]['bills'][] = [
                '_id' => (string)$b['_id'],
                'billNumber' => str_replace('-', '', (string)($b['billNumber'] ?? '')),
                'orderNumber' => str_replace('-', '', (string)($b['orderNumber'] ?? '')),
                'billDate' => $b['billDate'] ?? '',
                'dueDate' => $b['dueDate'] ?? ($b['billDate'] ?? ''),
                'status' => $b['status'] ?? 'OPEN',
                'totalAmount' => $amt,
                'paidAmount' => $paid,
                'currency' => $b['currency'] ?? $baseCurrency,
                'notes' => $b['notes'] ?? '',
                'items' => $b['items'] ?? [],
            ];
        }
        $vendorDetails = array_values($vendorMap);
        usort($vendorDetails, fn($a, $b) => $b['totalAmount'] <=> $a['totalAmount']);

        jsonSuccess([
            'currency' => $baseCurrency,
            'revenue' => [
                'ticketSales' => $airTotal,
                'serviceFees' => $hotelTotal + $visaTotal + $refundIncTotal,
                'totalRevenue' => $totalRevenue,
                'incomeCategories' => [
                    ['key' => 'AIR_TICKETS', 'label' => 'AIR TICKETS', 'amount' => $airTotal, 'count' => count($airEntries), 'entries' => $airEntries],
                    ['key' => 'HOTELS', 'label' => 'HOTELS', 'amount' => $hotelTotal, 'count' => count($hotelEntries), 'entries' => $hotelEntries],
                    ['key' => 'REFUND', 'label' => 'REFUND', 'amount' => $refundIncTotal, 'count' => count($refundEntries), 'entries' => $refundEntries],
                    ['key' => 'VISA', 'label' => 'VISA', 'amount' => $visaTotal, 'count' => count($visaEntries), 'entries' => $visaEntries],
                ],
            ],
            'directCosts' => ['vendorTicketCost' => 0, 'refundCosts' => $refundCosts, 'totalDirectCosts' => $refundCosts],
            'grossProfit' => $grossProfit,
            'expenses' => ['byCategory' => $catExp, 'vendorDetails' => $vendorDetails, 'totalExpenses' => $totalExp],
            'netProfit' => $grossProfit - $totalExp,
        ]);
    }

    if ($reportType === 'vendor-purchases') {
        $allVendors = JsonStore::find('vendors', fn($v) => (string)($v['companyId'] ?? '') === $companyId);
        $bills = array_values(array_filter(JsonStore::all('bills'), fn($b) => (string)($b['companyId'] ?? '') === $companyId && ($b['status'] ?? '') !== 'VOID' && $inDateRange($b['billDate'] ?? $b['createdAt'] ?? '')));

        $vendorMap = [];
        $byVendorId = [];
        foreach ($allVendors as $v) {
            $vName = trim((string)($v['vendorName'] ?? $v['displayName'] ?? 'Vendor'));
            $key = strtoupper($vName);
            $byVendorId[(string)$v['_id']] = $key;
            if (!empty($v['vendorId'])) $byVendorId[(string)$v['vendorId']] = $key;
            if (!isset($vendorMap[$key])) {
                $vendorMap[$key] = ['vendorName' => $vName, 'vendorId' => (string)($v['vendorId'] ?? $v['_id']), 'totalAmount' => 0.0, 'paidAmount' => 0.0, 'billCount' => 0, 'bills' => []];
            }
        }
        foreach ($bills as $b) {
            $rawName = trim((string)($b['vendorName'] ?? 'Vendor'));
            $key = $byVendorId[(string)($b['vendorId'] ?? '')] ?? strtoupper($rawName);
            if (!isset($vendorMap[$key])) {
                $vendorMap[$key] = ['vendorName' => $rawName, 'vendorId' => (string)($b['vendorId'] ?? ''), 'totalAmount' => 0.0, 'paidAmount' => 0.0, 'billCount' => 0, 'bills' => []];
            }
            $amt = (float)($b['totalAmount'] ?? 0);
            $paid = ($b['status'] ?? '') === 'PAID' ? $amt : (float)($b['paidAmount'] ?? 0);
            $vendorMap[$key]['totalAmount'] += $amt;
            $vendorMap[$key]['paidAmount'] += $paid;
            $vendorMap[$key]['billCount'] += 1;
            $vendorMap[$key]['bills'][] = [
                '_id' => (string)$b['_id'],
                'billNumber' => str_replace('-', '', (string)($b['billNumber'] ?? '')),
                'orderNumber' => str_replace('-', '', (string)($b['orderNumber'] ?? '')),
                'billDate' => $b['billDate'] ?? '',
                'dueDate' => $b['dueDate'] ?? ($b['billDate'] ?? ''),
                'status' => $b['status'] ?? 'OPEN',
                'totalAmount' => $amt,
                'paidAmount' => $paid,
                'currency' => $b['currency'] ?? $baseCurrency,
                'paymentMethod' => $b['paymentMethod'] ?? '',
                'notes' => $b['notes'] ?? '',
                'items' => $b['items'] ?? [],
            ];
        }
        $list = array_values($vendorMap);
        usort($list, fn($a, $b) => ($b['totalAmount'] <=> $a['totalAmount']) ?: strcmp($a['vendorName'], $b['vendorName']));
        jsonSuccess(['currency' => $baseCurrency, 'vendorExpenses' => $list]);
    }

    if ($reportType === 'staff-sales') {
        $invoices = array_values(array_filter(JsonStore::all('invoices'), fn($i) => $matchesCompFy($i) && !in_array($i['paymentStatus'] ?? '', ['CANCELLED', 'CREDIT'], true) && $inDateRange($i['invoiceDate'] ?? $i['createdAt'] ?? '')));
        $staffMap = [];
        foreach ($invoices as $inv) {
            $name = trim((string)($inv['salesperson'] ?? 'Staff'));
            if (!isset($staffMap[$name])) $staffMap[$name] = ['staffName' => $name, 'invoiceCount' => 0, 'ticketsCount' => 0, 'totalSales' => 0.0, 'totalProfit' => 0.0, 'invoices' => []];
            $amt = $invInBase($inv, 'totalAmount');
            $prof = (float)($inv['profitTotal'] ?? ($amt - (float)($inv['vendorCostTotal'] ?? 0)));
            $staffMap[$name]['invoiceCount'] += 1;
            $staffMap[$name]['ticketsCount'] += is_array($inv['items'] ?? null) ? count($inv['items']) : 1;
            $staffMap[$name]['totalSales'] += $amt;
            $staffMap[$name]['totalProfit'] += $prof;
            $staffMap[$name]['invoices'][] = $inv;
        }
        $list = array_values($staffMap);
        usort($list, fn($a, $b) => $b['totalSales'] <=> $a['totalSales']);
        jsonSuccess(['currency' => $baseCurrency, 'staffSales' => $list]);
    }

    if ($reportType === 'customer-sales') {
        $invoices = array_values(array_filter(JsonStore::all('invoices'), fn($i) => $matchesCompFy($i) && !in_array($i['paymentStatus'] ?? '', ['CANCELLED', 'CREDIT'], true) && $inDateRange($i['invoiceDate'] ?? $i['createdAt'] ?? '')));
        $custMap = [];
        foreach ($invoices as $inv) {
            $cName = trim((string)($inv['customerName'] ?? $inv['customerId'] ?? 'Customer'));
            $cid = (string)($inv['customerId'] ?? $cName);
            if (!isset($custMap[$cid])) $custMap[$cid] = ['customerId' => $cid, 'customerName' => $cName, 'invoiceCount' => 0, 'totalSales' => 0.0, 'totalPaid' => 0.0, 'balanceDue' => 0.0, 'invoices' => []];
            $custMap[$cid]['invoiceCount'] += 1;
            $custMap[$cid]['totalSales'] += $invInBase($inv, 'totalAmount');
            $custMap[$cid]['totalPaid'] += $invInBase($inv, 'paidAmount');
            $custMap[$cid]['balanceDue'] += $invInBase($inv, 'outstandingAmount');
            $custMap[$cid]['invoices'][] = $inv;
        }
        $list = array_values($custMap);
        usort($list, fn($a, $b) => $b['totalSales'] <=> $a['totalSales']);
        jsonSuccess(['currency' => $baseCurrency, 'customerSales' => $list]);
    }

    if ($reportType === 'item-sales') {
        $invoices = array_values(array_filter(JsonStore::all('invoices'), fn($i) => $matchesCompFy($i) && !in_array($i['paymentStatus'] ?? '', ['CANCELLED', 'CREDIT'], true) && $inDateRange($i['invoiceDate'] ?? $i['createdAt'] ?? '')));
        $itemMap = [];
        foreach ($invoices as $inv) {
            $rate = (($inv['currency'] ?? '') && $inv['currency'] !== $baseCurrency) ? ((float)($inv['exchangeRate'] ?? 1)) : 1.0;
            foreach ($inv['items'] ?? [] as $it) {
                $iName = trim((string)($it['itemName'] ?? $it['airlineName'] ?? $it['description'] ?? 'Item'));
                if (!isset($itemMap[$iName])) $itemMap[$iName] = ['itemName' => $iName, 'quantitySold' => 0, 'invoiceCount' => 0, 'totalSales' => 0.0, 'invoices' => []];
                $qty = (int)($it['quantity'] ?? 1);
                $amt = (float)($it['total'] ?? 0) * $rate;
                $itemMap[$iName]['quantitySold'] += $qty;
                $itemMap[$iName]['invoiceCount'] += 1;
                $itemMap[$iName]['totalSales'] += $amt;
                $itemMap[$iName]['invoices'][] = ['_id' => $inv['_id'], 'invoiceNumber' => $inv['invoiceNumber'], 'invoiceDate' => $inv['invoiceDate'], 'customerName' => $inv['customerName'], 'quantity' => $qty, 'amount' => $amt, 'currency' => $baseCurrency];
            }
        }
        $list = array_values($itemMap);
        usort($list, fn($a, $b) => $b['totalSales'] <=> $a['totalSales']);
        jsonSuccess(['currency' => $baseCurrency, 'itemSales' => $list]);
    }

    jsonError('Unsupported report type', 400);
}
