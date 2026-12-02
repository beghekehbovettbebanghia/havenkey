<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . DIRECTORY_SEPARATOR . 'db.php';

if ($argc !== 2 || !preg_match('/^[a-z0-9]{3,30}$/', strtolower($argv[1]))) {
    fwrite(STDERR, "Usage: php promote-admin.php <registered-username>\n");
    exit(2);
}

$statement = database()->prepare("UPDATE users SET role = 'admin' WHERE username = ?");
$statement->execute(array(strtolower($argv[1])));
if ($statement->rowCount() !== 1) {
    fwrite(STDERR, "No matching account was found or the account is already an administrator.\n");
    exit(1);
}

fwrite(STDOUT, "Administrator role granted to " . strtolower($argv[1]) . ".\n");
