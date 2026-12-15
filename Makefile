.PHONY: build test demo grafico serve assets check clean

build:
	./bin/ara633 --version

test:
	node --test tests/*.test.ts

demo:
	./bin/ara633 demo

grafico:
	./bin/ara633 grafico > assets/grafico.svg

serve:
	./bin/ara633 serve

assets:
	python3 tools/gerar_assets.py

check: test
	./bin/ara633 grafico > /tmp/ara633-grafico-check.svg
	diff assets/grafico.svg /tmp/ara633-grafico-check.svg
	./bin/ara633 demo > /dev/null
	./bin/ara633 sincronizar exemplo/estoque-exemplo.json > /dev/null

clean:
	rm -rf node_modules dist
