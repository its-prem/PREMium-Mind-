<?php
/**
 * Only after eKalyan / the Welfare Department has approved IN WRITING that PREMium Mind may take the student's password
 * and pass it to their API: copy this file to premind/ekalyan_config.php and fill in what they give.
 * Delete the file to switch the feature off. The real file holds a secret: never put it in GitHub.
 * The request fields in ekalyan_api.php must be matched to their API document. An OTP or CAPTCHA step is not handled.
 */
return [
    'password_login_approved' => false, // set true only with their written approval
    'login_url' => 'https://EXAMPLE.gov.in/api/student/login',
    'data_url'  => 'https://EXAMPLE.gov.in/api/student/application',
    'headers'   => ['X-API-Key: FROM_EKALYAN'],
    // change the right-hand side to the names in their API document; anything not listed is not shown
    'map'           => fn(array $r) => [
        'student'     => ['Name' => $r['name'] ?? null, 'Application number' => $r['applicationNo'] ?? null, 'Registration number' => $r['registrationNo'] ?? null],
        'application' => ['Academic year' => $r['academicYear'] ?? null, 'Scholarship scheme' => $r['scheme'] ?? null,
                          'Application status' => $r['status'] ?? null, 'Verification status' => $r['verification'] ?? null],
        'payment'     => ['Payment status' => $r['paymentStatus'] ?? null, 'Amount' => $r['amount'] ?? null],
        'documents'   => $r['documents'] ?? [],   // [{ name, status, url }]
        'remarks'     => $r['remarks'] ?? [],     // ['text', ...]
        'other'       => [],
    ],
];
