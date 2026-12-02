<?php
declare(strict_types=1);

function database(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $host = getenv('HAVENKEY_DB_HOST');
    if ($host === false || $host === '') {
        $host = '127.0.0.1';
    }
    $port = getenv('HAVENKEY_DB_PORT') ?: '3306';
    $name = getenv('HAVENKEY_DB_NAME') ?: 'havenkey';
    $username = getenv('HAVENKEY_DB_USER') ?: 'root';
    $password = getenv('HAVENKEY_DB_PASSWORD');
    if ($password === false) {
        $password = '';
    }

    $pdo = new PDO(
        'mysql:host=' . $host . ';port=' . $port . ';dbname=' . $name . ';charset=utf8mb4',
        $username,
        $password,
        array(
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        )
    );
    $schema = file_get_contents(__DIR__ . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . 'schema.sql');
    if ($schema === false) {
        throw new RuntimeException('Unable to read the database schema.');
    }
    foreach (explode(';', $schema) as $statement) {
        $statement = trim($statement);
        if ($statement !== '') {
            $pdo->exec($statement);
        }
    }
    return $pdo;
}
