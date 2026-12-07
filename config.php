<?php

// PIN del organizador para entrar a #admin. Ponlo en config.local.php (no se sube a git):
//   <?php return ['pin_admin' => 'tu-pin'];
// o con la variable de entorno POSADA_PIN.
$local = __DIR__.'/config.local.php';

return (is_file($local) ? require $local : []) + [
    'pin_admin' => getenv('POSADA_PIN') ?: '2412',
];
