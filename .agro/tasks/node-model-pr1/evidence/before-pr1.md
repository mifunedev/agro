Docker server 29.9.3, image ghcr.io/mifunedev/mifunetu:0.41.1
run initial: agrotest-run
run after restart: agrotest-run
run after kill+start: agrotest-run
run after recreate: agrotest-run
compose initial: agrotest-cmp
compose after restart: agrotest-cmp
compose after force-recreate: agrotest-cmp
Not exercised: Docker daemon restart (would affect containers this session did not create).
