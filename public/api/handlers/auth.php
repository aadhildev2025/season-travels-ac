<?php

function handleAuthLogin(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);
    $body = getJsonBody();
    $identifier = strtolower(trim((string)($body['username'] ?? $body['email'] ?? '')));
    $password = (string)($body['password'] ?? '');

    if (!$identifier || !$password) {
        jsonError('Username/email and password are required.', 400);
    }

    $user = JsonStore::findOne('users', function ($u) use ($identifier) {
        return strtolower((string)($u['username'] ?? '')) === $identifier
            || strtolower((string)($u['email'] ?? '')) === $identifier;
    });

    if (!$user || empty($user['password']) || empty($user['isActive'])) {
        jsonError('Invalid credentials or inactive account.', 401);
    }

    if (!password_verify($password, (string)$user['password'])) {
        jsonError('Invalid username or password.', 401);
    }

    $tokenPayload = [
        'userId' => (string)$user['_id'],
        'username' => (string)($user['username'] ?? ''),
        'email' => (string)($user['email'] ?? ''),
        'role' => (string)($user['role'] ?? 'STAFF'),
        'assignedCompanies' => $user['assignedCompanies'] ?? [],
        'permissions' => $user['permissions'] ?? [],
    ];

    $token = jwt_encode($tokenPayload);
    jsonRaw([
        'success' => true,
        'token' => $token,
        'user' => [
            'id' => (string)$user['_id'],
            'name' => $user['name'] ?? '',
            'username' => $user['username'] ?? '',
            'email' => $user['email'] ?? '',
            'role' => $user['role'] ?? 'STAFF',
            'assignedCompanies' => $user['assignedCompanies'] ?? [],
            'permissions' => $user['permissions'] ?? [],
        ],
    ]);
}

function handleAuthMe(): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized.', 401);

    $user = JsonStore::findById('users', (string)$auth['userId']);
    if (!$user) jsonError('User not found.', 404);

    $method = $_SERVER['REQUEST_METHOD'];
    if ($method === 'GET') {
        unset($user['password']);
        $allCompanies = JsonStore::all('companies');
        if (($user['role'] ?? '') !== 'SUPER_ADMIN' && !in_array('*', $user['assignedCompanies'] ?? [], true)) {
            $assigned = $user['assignedCompanies'] ?? [];
            $allCompanies = array_values(array_filter($allCompanies, fn($c) => in_array((string)$c['_id'], $assigned, true)));
        }
        usort($allCompanies, function ($a, $b) {
            $aSE = ($a['code'] ?? '') === 'SE' || ($a['defaultCurrency'] ?? '') === 'SEK' || ($a['country'] ?? '') === 'Sweden';
            $bSE = ($b['code'] ?? '') === 'SE' || ($b['defaultCurrency'] ?? '') === 'SEK' || ($b['country'] ?? '') === 'Sweden';
            if ($aSE && !$bSE) return -1;
            if (!$aSE && $bSE) return 1;
            return strcmp((string)($a['name'] ?? ''), (string)($b['name'] ?? ''));
        });
        jsonRaw(['success' => true, 'user' => $user, 'companies' => $allCompanies]);
    }

    if ($method === 'PATCH') {
        $body = getJsonBody();
        $patch = [];
        if (isset($body['name'])) {
            $trimmed = trim((string)$body['name']);
            if (!$trimmed) jsonError('Name cannot be empty.', 400);
            $patch['name'] = $trimmed;
        }
        if (isset($body['username'])) {
            $uname = strtolower(trim((string)$body['username']));
            if (!$uname) jsonError('Username cannot be empty.', 400);
            if (!preg_match('/^[a-zA-Z0-9._-]+$/', $uname)) {
                jsonError('Username can only contain letters, numbers, dots, hyphens, and underscores.', 400);
            }
            $dup = JsonStore::findOne('users', fn($u) => strtolower((string)($u['username'] ?? '')) === $uname && (string)$u['_id'] !== (string)$user['_id']);
            if ($dup) jsonError("Username \"{$uname}\" is already taken by another user.", 400);
            $patch['username'] = $uname;
        }
        if (isset($body['email'])) {
            $em = strtolower(trim((string)$body['email']));
            if ($em) {
                $dup = JsonStore::findOne('users', fn($u) => strtolower((string)($u['email'] ?? '')) === $em && (string)$u['_id'] !== (string)$user['_id']);
                if ($dup) jsonError("Email \"{$em}\" is already in use.", 400);
                $patch['email'] = $em;
            }
        }
        if (!empty($body['password'])) {
            $patch['password'] = password_hash((string)$body['password'], PASSWORD_BCRYPT);
        }
        $updated = JsonStore::updateById('users', (string)$user['_id'], $patch);
        if ($updated) unset($updated['password']);
        jsonRaw(['success' => true, 'user' => $updated]);
    }

    jsonError('Method not allowed', 405);
}

function handleCompanies(): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    $method = $_SERVER['REQUEST_METHOD'];

    if ($method === 'GET') {
        $list = JsonStore::all('companies');
        if (($auth['role'] ?? '') !== 'SUPER_ADMIN' && !in_array('*', $auth['assignedCompanies'] ?? [], true)) {
            $assigned = $auth['assignedCompanies'] ?? [];
            $list = array_values(array_filter($list, fn($c) => in_array((string)$c['_id'], $assigned, true)));
        }
        usort($list, fn($a, $b) => strcmp((string)($a['name'] ?? ''), (string)($b['name'] ?? '')));
        jsonSuccess($list);
    }

    if ($method === 'POST') {
        if (($auth['role'] ?? '') !== 'SUPER_ADMIN') {
            jsonError('Super Admin access required to create companies.', 403);
        }
        $body = getJsonBody();
        $code = strtoupper(trim((string)($body['code'] ?? '')));
        if (!$code) jsonError('Company code is required', 400);
        if (JsonStore::findOne('companies', fn($c) => strtoupper((string)($c['code'] ?? '')) === $code)) {
            jsonError('Company code already exists.', 400);
        }
        $body['code'] = $code;
        $created = JsonStore::insert('companies', $body);
        recordAuditLog([
            'userId' => $auth['userId'],
            'userName' => $auth['email'] ?? '',
            'companyId' => $created['_id'],
            'action' => 'CREATE_COMPANY',
            'module' => 'ADMINISTRATION',
            'recordId' => $created['_id'],
            'newValues' => $body,
        ]);
        jsonSuccess($created, 201);
    }

    if ($method === 'PUT') {
        $body = getJsonBody();
        $targetId = (string)($body['_id'] ?? $body['companyId'] ?? '');
        if (!$targetId) jsonError('Company ID required', 400);
        if (!hasCompanyAccess($auth, $targetId)) {
            jsonError('Forbidden: No access to modify this company', 403);
        }
        unset($body['_id'], $body['companyId']);
        $updated = JsonStore::updateById('companies', $targetId, $body);
        if (!$updated) jsonError('Company not found', 404);
        recordAuditLog([
            'userId' => $auth['userId'],
            'userName' => $auth['email'] ?? '',
            'companyId' => $targetId,
            'action' => 'UPDATE_COMPANY_SETTINGS',
            'module' => 'SETTINGS',
            'recordId' => $targetId,
            'newValues' => $body,
        ]);
        jsonSuccess($updated);
    }

    if ($method === 'DELETE') {
        if (($auth['role'] ?? '') !== 'SUPER_ADMIN') jsonError('Super Admin required', 403);
        $id = $_GET['id'] ?? $_GET['_id'] ?? '';
        if (!$id) jsonError('Company ID required', 400);
        JsonStore::deleteById('companies', (string)$id);
        jsonSuccess(['deleted' => true]);
    }

    jsonError('Method not allowed', 405);
}

function handleUsers(): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    $method = $_SERVER['REQUEST_METHOD'];

    if ($method === 'GET') {
        $users = JsonStore::all('users');
        $clean = array_map(function ($u) {
            unset($u['password']);
            return $u;
        }, $users);
        jsonSuccess($clean);
    }

    if (!in_array($auth['role'] ?? '', ['SUPER_ADMIN', 'COMPANY_ADMIN'], true)) {
        jsonError('Admin access required', 403);
    }

    if ($method === 'POST') {
        $body = getJsonBody();
        $name = trim((string)($body['name'] ?? ''));
        $username = strtolower(trim((string)($body['username'] ?? '')));
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $password = (string)($body['password'] ?? '');
        if (!$name || !$password || (!$username && !$email)) {
            jsonError('Name, username/email, and password are required', 400);
        }
        if ($username && JsonStore::findOne('users', fn($u) => strtolower((string)($u['username'] ?? '')) === $username)) {
            jsonError('Username already exists', 400);
        }
        if ($email && JsonStore::findOne('users', fn($u) => strtolower((string)($u['email'] ?? '')) === $email)) {
            jsonError('Email already exists', 400);
        }
        $created = JsonStore::insert('users', [
            'name' => $name,
            'username' => $username ?: explode('@', $email)[0],
            'email' => $email ?: "{$username}@seasontravels.com",
            'password' => password_hash($password, PASSWORD_BCRYPT),
            'role' => $body['role'] ?? 'STAFF',
            'assignedCompanies' => $body['assignedCompanies'] ?? ['*'],
            'permissions' => $body['permissions'] ?? [],
            'isActive' => $body['isActive'] ?? true,
        ]);
        unset($created['password']);
        recordAuditLog([
            'userId' => $auth['userId'],
            'userName' => $auth['email'] ?? '',
            'companyId' => 'ALL',
            'action' => 'CREATE_USER',
            'module' => 'USERS',
            'recordId' => $created['_id'],
            'newValues' => ['name' => $name, 'role' => $created['role']],
        ]);
        jsonSuccess($created, 201);
    }

    if ($method === 'PUT' || $method === 'PATCH') {
        $body = getJsonBody();
        $id = (string)($body['_id'] ?? $body['id'] ?? '');
        if (!$id) jsonError('User ID required', 400);
        $patch = $body;
        unset($patch['_id'], $patch['id']);
        if (!empty($patch['password'])) {
            $patch['password'] = password_hash((string)$patch['password'], PASSWORD_BCRYPT);
        } else {
            unset($patch['password']);
        }
        if (isset($patch['username'])) $patch['username'] = strtolower(trim((string)$patch['username']));
        if (isset($patch['email'])) $patch['email'] = strtolower(trim((string)$patch['email']));
        $updated = JsonStore::updateById('users', $id, $patch);
        if (!$updated) jsonError('User not found', 404);
        unset($updated['password']);
        jsonSuccess($updated);
    }

    if ($method === 'DELETE') {
        $id = (string)($_GET['id'] ?? $_GET['_id'] ?? '');
        if (!$id) jsonError('User ID required', 400);
        if ($id === (string)$auth['userId']) jsonError('Cannot delete your own account', 400);
        JsonStore::deleteById('users', $id);
        jsonSuccess(['deleted' => true]);
    }

    jsonError('Method not allowed', 405);
}

function handleFinancialYears(): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    $method = $_SERVER['REQUEST_METHOD'];

    if ($method === 'GET') {
        $companyId = (string)($_GET['companyId'] ?? '');
        if (!$companyId) jsonError('companyId query parameter is required', 400);
        if (!hasCompanyAccess($auth, $companyId)) jsonError('Forbidden', 403);
        $list = JsonStore::find('financialyears', fn($f) => ($companyId === 'ALL' || (string)($f['companyId'] ?? '') === $companyId));
        usort($list, fn($a, $b) => strcmp((string)($b['yearLabel'] ?? ''), (string)($a['yearLabel'] ?? '')));
        jsonSuccess($list);
    }

    if ($method === 'POST') {
        $body = getJsonBody();
        $companyId = (string)($body['companyId'] ?? '');
        $yearLabel = (string)($body['yearLabel'] ?? '');
        $startDate = (string)($body['startDate'] ?? '');
        $endDate = (string)($body['endDate'] ?? '');
        if (!$companyId || !$yearLabel || !$startDate || !$endDate) {
            jsonError('companyId, yearLabel, startDate, and endDate are required', 400);
        }
        if (!hasCompanyAccess($auth, $companyId)) jsonError('Forbidden', 403);
        if (JsonStore::findOne('financialyears', fn($f) => (string)($f['companyId'] ?? '') === $companyId && (string)($f['yearLabel'] ?? '') === $yearLabel)) {
            jsonError("Financial year {$yearLabel} already exists for this company.", 400);
        }
        $created = JsonStore::insert('financialyears', [
            'companyId' => $companyId,
            'yearLabel' => $yearLabel,
            'startDate' => $startDate,
            'endDate' => $endDate,
            'status' => 'OPEN',
        ]);
        jsonSuccess($created, 201);
    }

    if ($method === 'PUT') {
        if (!in_array($auth['role'] ?? '', ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ACCOUNTANT'], true)) {
            jsonError('Forbidden', 403);
        }
        $body = getJsonBody();
        $id = (string)($body['_id'] ?? $body['id'] ?? '');
        $status = (string)($body['status'] ?? '');
        if (!$id || !$status) jsonError('ID and status required', 400);
        $updated = JsonStore::updateById('financialyears', $id, ['status' => $status]);
        if (!$updated) jsonError('Financial year not found', 404);
        jsonSuccess($updated);
    }

    jsonError('Method not allowed', 405);
}

function handleAuditLogs(): void {
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    $method = $_SERVER['REQUEST_METHOD'];

    if ($method === 'GET') {
        $companyId = (string)($_GET['companyId'] ?? 'ALL');
        $logs = JsonStore::find('auditlogs', function ($l) use ($companyId) {
            if ($companyId === 'ALL' || !$companyId) return true;
            return (string)($l['companyId'] ?? '') === $companyId || (string)($l['companyId'] ?? '') === 'ALL';
        });
        usort($logs, fn($a, $b) => strcmp((string)($b['timestamp'] ?? $b['createdAt'] ?? ''), (string)($a['timestamp'] ?? $a['createdAt'] ?? '')));
        jsonSuccess(array_slice($logs, 0, 300));
    }

    if ($method === 'DELETE') {
        if (($auth['role'] ?? '') !== 'SUPER_ADMIN') jsonError('Super Admin required', 403);
        JsonStore::saveAll('auditlogs', []);
        jsonSuccess(['cleared' => true]);
    }

    jsonError('Method not allowed', 405);
}

function handleClearTestData(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    if (!in_array($auth['role'] ?? '', ['SUPER_ADMIN', 'COMPANY_ADMIN'], true)) {
        jsonError('Forbidden', 403);
    }
    $body = getJsonBody();
    $companyId = (string)($body['companyId'] ?? 'ALL');
    $collections = ['quotations', 'invoices', 'bills', 'payments', 'refundnotes', 'creditnotes', 'expenses', 'tickets', 'accountingtransactions'];
    foreach ($collections as $col) {
        if ($companyId === 'ALL') {
            JsonStore::saveAll($col, []);
        } else {
            JsonStore::deleteMany($col, fn($r) => (string)($r['companyId'] ?? '') === $companyId);
        }
    }
    recordAuditLog([
        'userId' => $auth['userId'],
        'userName' => $auth['email'] ?? '',
        'companyId' => $companyId,
        'action' => 'CLEAR_TEST_DATA',
        'module' => 'SETTINGS',
        'recordId' => $companyId,
    ]);
    jsonSuccess(['cleared' => true]);
}

function handleClearAttachments(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') jsonError('Method not allowed', 405);
    $auth = verifyApiAuth();
    if (!$auth) jsonError('Unauthorized', 401);
    if (!in_array($auth['role'] ?? '', ['SUPER_ADMIN', 'COMPANY_ADMIN'], true)) {
        jsonError('Forbidden', 403);
    }
    $body = getJsonBody();
    $year = trim((string)($body['year'] ?? ''));
    $companyId = trim((string)($body['companyId'] ?? 'ALL'));
    if (!$year || ($year !== 'ALL' && !preg_match('/^\d{4}$/', $year))) {
        jsonError('A valid 4-digit year or ALL is required.', 400);
    }

    $matchesYear = function ($doc, $dateField) use ($year) {
        if ($year === 'ALL') return true;
        $d = (string)($doc[$dateField] ?? '');
        if ($d !== '') return strpos($d, $year) === 0;
        $c = (string)($doc['createdAt'] ?? '');
        return strpos($c, $year) === 0;
    };

    $deletedUrls = [];
    $clearedInvoices = 0;
    $clearedBills = 0;

    $invoices = JsonStore::all('invoices');
    foreach ($invoices as $i => $inv) {
        if ($companyId !== 'ALL' && (string)($inv['companyId'] ?? '') !== $companyId) continue;
        if (empty($inv['attachments']) || !is_array($inv['attachments'])) continue;
        if (!$matchesYear($inv, 'invoiceDate')) continue;
        foreach ($inv['attachments'] as $att) {
            if (!empty($att['dataUrl']) && preg_match('/^https?:\/\//i', (string)$att['dataUrl'])) {
                $deletedUrls[] = $att['dataUrl'];
            }
        }
        $invoices[$i]['attachments'] = [];
        $clearedInvoices++;
    }
    if ($clearedInvoices > 0) JsonStore::saveAll('invoices', $invoices);

    $bills = JsonStore::all('bills');
    foreach ($bills as $i => $b) {
        if ($companyId !== 'ALL' && (string)($b['companyId'] ?? '') !== $companyId) continue;
        if (empty($b['attachments']) || !is_array($b['attachments'])) continue;
        if (!$matchesYear($b, 'billDate')) continue;
        foreach ($b['attachments'] as $att) {
            if (!empty($att['dataUrl']) && preg_match('/^https?:\/\//i', (string)$att['dataUrl'])) {
                $deletedUrls[] = $att['dataUrl'];
            }
        }
        $bills[$i]['attachments'] = [];
        $clearedBills++;
    }
    if ($clearedBills > 0) JsonStore::saveAll('bills', $bills);

    jsonSuccess([
        'year' => $year,
        'clearedInvoices' => $clearedInvoices,
        'clearedBills' => $clearedBills,
        'deletedUrls' => $deletedUrls,
    ]);
}
