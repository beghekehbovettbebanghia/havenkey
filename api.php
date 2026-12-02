<?php
declare(strict_types=1);

require_once __DIR__ . DIRECTORY_SEPARATOR . 'db.php';

function respond(int $status, array $data): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data);
    exit;
}

function requestBody(): array
{
    $raw = file_get_contents('php://input');
    $data = json_decode($raw === false ? '' : $raw, true);
    if (!is_array($data)) {
        respond(400, array('error' => 'A valid JSON request body is required.'));
    }
    return $data;
}

function currentUser(PDO $pdo): ?array
{
    if (empty($_SESSION['user_id'])) {
        return null;
    }
    $statement = $pdo->prepare('SELECT id, username, email, role, name, phone, location, bio FROM users WHERE id = ?');
    $statement->execute(array($_SESSION['user_id']));
    $user = $statement->fetch();
    if (!$user) {
        $_SESSION = array();
        return null;
    }
    return $user;
}

function requireUser(PDO $pdo): array
{
    $user = currentUser($pdo);
    if (!$user) {
        respond(401, array('error' => 'Please sign in to continue.'));
    }
    return $user;
}

function requireCsrf(): void
{
    $provided = isset($_SERVER['HTTP_X_CSRF_TOKEN']) ? $_SERVER['HTTP_X_CSRF_TOKEN'] : '';
    $expected = isset($_SESSION['csrf_token']) ? $_SESSION['csrf_token'] : '';
    if (!$expected || !$provided || !hash_equals($expected, $provided)) {
        respond(403, array('error' => 'Your session expired. Refresh the page and try again.'));
    }
}

function validateProfile(array $body): array
{
    $name = trim(isset($body['name']) ? (string)$body['name'] : '');
    $email = trim(isset($body['email']) ? (string)$body['email'] : '');
    $phone = trim(isset($body['phone']) ? (string)$body['phone'] : '');
    $location = trim(isset($body['location']) ? (string)$body['location'] : '');
    $bio = trim(isset($body['bio']) ? (string)$body['bio'] : '');

    if ($name === '' || strlen($name) > 120 || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190) {
        respond(422, array('error' => 'Enter a valid name and email address.'));
    }
    if ($phone === '' || strlen($phone) > 40 || strlen($location) > 120 || strlen($bio) > 400) {
        respond(422, array('error' => 'Check the phone, location, and biography lengths.'));
    }

    return array($name, $email, $phone, $location, $bio);
}

function propertyRequests(PDO $pdo, array $user): array
{
    $sql = 'SELECT r.id, r.user_id, u.name AS owner_name, u.username, r.property_name, r.area, r.units, r.description, r.needs, r.fee_cfa, r.payment_method, r.payment_reference, r.payment_status, r.status, r.created_at, r.verified_at, r.submitted_at
            FROM property_requests r JOIN users u ON u.id = r.user_id';
    if ($user['role'] !== 'admin') {
        $sql .= ' WHERE r.user_id = :user_id';
    }
    $sql .= ' ORDER BY r.id DESC';
    $statement = $pdo->prepare($sql);
    if ($user['role'] !== 'admin') {
        $statement->bindValue(':user_id', $user['id'], PDO::PARAM_INT);
    }
    $statement->execute();
    return $statement->fetchAll();
}

function validatePropertyRequest(array $body): array
{
    $propertyName = trim(isset($body['propertyName']) ? (string)$body['propertyName'] : '');
    $area = trim(isset($body['area']) ? (string)$body['area'] : '');
    $unitsValue = isset($body['units']) ? trim((string)$body['units']) : '';
    $description = trim(isset($body['description']) ? (string)$body['description'] : '');
    $needs = trim(isset($body['needs']) ? (string)$body['needs'] : '');
    $areas = array('Molyko', 'Bonduma', 'Great Soppo', 'Mile 16', 'Mile 17', 'Bokwango', 'Other');
    $units = $unitsValue === '' ? null : filter_var($unitsValue, FILTER_VALIDATE_INT, array('options' => array('min_range' => 1, 'max_range' => 10000)));

    if (strlen($propertyName) > 120 || !in_array($area, $areas, true) || strlen($description) < 5 || strlen($description) > 3000 ||
        strlen($needs) > 1000 || ($unitsValue !== '' && $units === false)) {
        respond(422, array('error' => 'Check the property details and try again.'));
    }

    return array($propertyName, $area, $units, $description, $needs);
}

function runApi(): void
{
    $secure = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    session_set_cookie_params(array(
        'lifetime' => 0,
        'path' => '/',
        'secure' => $secure,
        'httponly' => true,
        'samesite' => 'Lax',
    ));
    session_start();

    $pdo = database();
    $action = isset($_GET['action']) ? (string)$_GET['action'] : '';
    $method = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET';

    if ($action === 'session' && $method === 'GET') {
        if (empty($_SESSION['csrf_token'])) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }
        $user = currentUser($pdo);
        respond(200, array(
            'authenticated' => $user !== null,
            'user' => $user,
            'csrfToken' => $_SESSION['csrf_token'],
        ));
    }

    if ($action === 'register' && $method === 'POST') {
        requireCsrf();
        $body = requestBody();
        $username = strtolower(trim(isset($body['username']) ? (string)$body['username'] : ''));
        $password = isset($body['password']) ? (string)$body['password'] : '';
        list($name, $email, $phone) = array_slice(validateProfile($body), 0, 3);
        if (!preg_match('/^[a-z0-9]{3,30}$/', $username)) {
            respond(422, array('error' => 'Username must be 3 to 30 lowercase letters or numbers.'));
        }
        if (strlen($password) < 10 || strlen($password) > 4096) {
            respond(422, array('error' => 'Use a password with at least 10 characters.'));
        }
        $statement = $pdo->prepare('SELECT 1 FROM users WHERE username = ? OR email = ?');
        $statement->execute(array($username, $email));
        if ($statement->fetch()) {
            respond(409, array('error' => 'That username or email is already registered.'));
        }
        $statement = $pdo->prepare('INSERT INTO users (username, email, password_hash, name, phone) VALUES (?, ?, ?, ?, ?)');
        $statement->execute(array($username, $email, password_hash($password, PASSWORD_DEFAULT), $name, $phone));
        session_regenerate_id(true);
        $_SESSION['user_id'] = (int)$pdo->lastInsertId();
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        respond(201, array('user' => currentUser($pdo), 'csrfToken' => $_SESSION['csrf_token']));
    }

    if ($action === 'login' && $method === 'POST') {
        requireCsrf();
        $body = requestBody();
        $username = strtolower(trim(isset($body['username']) ? (string)$body['username'] : ''));
        $password = isset($body['password']) ? (string)$body['password'] : '';
        $statement = $pdo->prepare('SELECT id, password_hash FROM users WHERE username = ?');
        $statement->execute(array($username));
        $account = $statement->fetch();
        if (!$account || !password_verify($password, $account['password_hash'])) {
            respond(401, array('error' => 'Username or password is incorrect.'));
        }
        session_regenerate_id(true);
        $_SESSION['user_id'] = (int)$account['id'];
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        respond(200, array('user' => currentUser($pdo), 'csrfToken' => $_SESSION['csrf_token']));
    }

    if ($action === 'logout' && $method === 'POST') {
        requireCsrf();
        $_SESSION = array();
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], '', $params['secure'], $params['httponly']);
        }
        session_destroy();
        respond(200, array('ok' => true));
    }

    if ($action === 'profile' && $method === 'PATCH') {
        requireCsrf();
        $user = requireUser($pdo);
        $body = requestBody();
        list($name, $email, $phone, $location, $bio) = validateProfile($body);
        $statement = $pdo->prepare('UPDATE users SET name = ?, email = ?, phone = ?, location = ?, bio = ? WHERE id = ?');
        try {
            $statement->execute(array($name, $email, $phone, $location, $bio, $user['id']));
        } catch (PDOException $error) {
            if ($error->getCode() === '23000') {
                respond(409, array('error' => 'That email address is already in use.'));
            }
            throw $error;
        }
        respond(200, array('user' => currentUser($pdo)));
    }

    if ($action === 'requests' && $method === 'GET') {
        $user = requireUser($pdo);
        respond(200, array('requests' => propertyRequests($pdo, $user)));
    }

    if ($action === 'requests' && $method === 'POST') {
        requireCsrf();
        $user = requireUser($pdo);
        if ($user['role'] !== 'landlord') {
            respond(403, array('error' => 'Only landlord accounts can add property requests.'));
        }
        $body = requestBody();
        list($propertyName, $area, $units, $description, $needs) = validatePropertyRequest($body);
        $paymentMethod = isset($body['paymentMethod']) ? (string)$body['paymentMethod'] : '';
        $paymentReference = trim(isset($body['paymentReference']) ? (string)$body['paymentReference'] : '');
        if (!in_array($paymentMethod, array('MTN Mobile Money', 'Orange Money'), true) ||
            $paymentReference === '' || strlen($paymentReference) > 120) {
            respond(422, array('error' => 'Choose MTN MoMo or Orange Money and enter the payment reference.'));
        }
        $statement = $pdo->prepare('INSERT INTO property_requests (user_id, property_name, area, units, description, needs, payment_method, payment_reference) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        try {
            $statement->execute(array($user['id'], $propertyName, $area, $units, $description, $needs, $paymentMethod, $paymentReference));
        } catch (PDOException $error) {
            if ($error->getCode() === '23000') {
                respond(409, array('error' => 'That payment reference has already been submitted.'));
            }
            throw $error;
        }
        respond(201, array('ok' => true));
    }

    if ($action === 'verify-request' && $method === 'POST') {
        requireCsrf();
        $user = requireUser($pdo);
        if ($user['role'] !== 'admin') {
            respond(403, array('error' => 'Administrator access is required.'));
        }
        $body = requestBody();
        $id = isset($body['id']) ? filter_var($body['id'], FILTER_VALIDATE_INT) : false;
        if (!$id || $id < 1) {
            respond(422, array('error' => 'A valid request ID is required.'));
        }
        $statement = $pdo->prepare("UPDATE property_requests SET payment_status = 'verified', status = 'verified', verified_at = CURRENT_TIMESTAMP WHERE id = ? AND payment_status = 'pending'");
        $statement->execute(array($id));
        if ($statement->rowCount() !== 1) {
            respond(409, array('error' => 'This request is not awaiting payment verification.'));
        }
        respond(200, array('ok' => true));
    }

    if ($action === 'submit-request' && $method === 'POST') {
        requireCsrf();
        $user = requireUser($pdo);
        if ($user['role'] !== 'landlord') {
            respond(403, array('error' => 'Only landlord accounts can submit property requests.'));
        }
        $body = requestBody();
        $id = isset($body['id']) ? filter_var($body['id'], FILTER_VALIDATE_INT) : false;
        if (!$id || $id < 1) {
            respond(422, array('error' => 'A valid request ID is required.'));
        }
        $statement = $pdo->prepare("UPDATE property_requests SET status = 'submitted', submitted_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ? AND payment_status = 'verified' AND status = 'verified'");
        $statement->execute(array($id, $user['id']));
        if ($statement->rowCount() !== 1) {
            respond(409, array('error' => 'Payment must be verified before you can submit this request.'));
        }
        respond(200, array('ok' => true));
    }

    respond(404, array('error' => 'API endpoint not found.'));
}

try {
    runApi();
} catch (Throwable $error) {
    error_log($error->__toString());
    respond(500, array('error' => 'The server could not complete the request. Please try again later.'));
}
