from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
    ctx=b.new_context()  # 全新 localStorage
    pg=ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://127.0.0.1:5173/report", wait_until="networkidle")
    pg.wait_for_selector("[data-module=report]", timeout=15000)
    pg.wait_for_timeout(500)
    print("direct /report RPT-SYN-90 rows:", pg.locator("tr", has_text="RPT-SYN-90").count())
    print("direct /report RPT-SYN-60 rows:", pg.locator("tr", has_text="RPT-SYN-60").count())
    print("90 row status:", pg.locator("tr", has_text="RPT-SYN-90").first.inner_text().splitlines()[-1])
    # 印制校样也应已由启动播种
    pg.goto("http://127.0.0.1:5173/print-proofs", wait_until="networkidle")
    pg.wait_for_selector(".data-table tbody tr", timeout=15000)
    print("proof rows:", pg.locator(".data-table tbody tr").count())
    b.close()
print("pageerrors:", errs or "none")
