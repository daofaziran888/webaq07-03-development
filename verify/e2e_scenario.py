#!/usr/bin/env python3
"""合成学校校样交付 + 学校通报全流程核对（Playwright + 系统 Chromium）。

用法：
  python e2e_scenario.py --base http://127.0.0.1:5173 --paths A,B --out /workspace/verify/artifacts
  python e2e_scenario.py --base http://127.0.0.1:8099 --paths A --tag release-A --standalone

路径 A：范围更正先行（B2）→ 甲原单办结、乙不计入 → B3 修订
路径 B：先停用 B1 → 原申请暂挂、甲回执留存 → B3 后凭同一申请续办甲一次
"""
import argparse
import json
import os
import sys
import time

from playwright.sync_api import sync_playwright, expect

B1 = "TB-EDITION-01-90"
B2 = "TB-EDITION-01-SCOPE"
B3 = "TB-EDITION-01-REV60"
JIA_RECEIPT = "QS-EDITION-01-JIA"
SECRET_TOKENS = ["稽核原话密记", "复查讨论密记", "2026-12-09", "教务讨论日期"]
PROOF_STRONG = "通报所载获准范围"
PROOF_EM = "按新通报范围重新核收"


class Report:
    def __init__(self, tag):
        self.tag = tag
        self.checks = []
        self.console_errors = []
        self.page_errors = []
        self.downloads = []

    def check(self, name, ok, detail=""):
        self.checks.append({"name": name, "ok": bool(ok), "detail": str(detail)[:500]})
        print(f"  [{'PASS' if ok else 'FAIL'}] {name}" + (f" — {detail}" if detail and not ok else ""))
        return bool(ok)

    @property
    def ok(self):
        return all(c["ok"] for c in self.checks) and not self.page_errors


def tid(page, testid):
    return page.locator(f'[data-testid="{testid}"]')


def wait_text(page, testid, needle, timeout=15000):
    expect(tid(page, testid)).to_contain_text(needle, timeout=timeout)


def download_click(page, selector, path, report, label):
    with page.expect_download(timeout=20000) as info:
        page.locator(selector).first.click()
    download = info.value
    download.save_as(path)
    report.downloads.append(path)
    print(f"  downloaded {label} -> {path}")
    return path


def assert_html(report, path, must_contain, must_not_contain, label):
    with open(path, encoding="utf-8") as f:
        html = f.read()
    for token in must_contain:
        report.check(f"{label} HTML 含「{token}」", token in html, f"missing in {os.path.basename(path)}")
    for token in must_not_contain:
        report.check(f"{label} HTML 无敏感信息「{token}」", token not in html, f"leak in {os.path.basename(path)}")
    return html


def leak_dom(report, page, stage):
    body = page.inner_text("body")
    for token in SECRET_TOKENS:
        report.check(f"[{stage}] 学校 DOM 不出现「{token}」", token not in body)


def run_path(pw, base, path_kind, outdir, tag, executable):
    report = Report(tag)
    os.makedirs(outdir, exist_ok=True)
    browser = pw.chromium.launch(
        executable_path=executable,
        args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
    )
    context = browser.new_context(viewport={"width": 1440, "height": 1100}, accept_downloads=True)
    page = context.new_page()
    page.on("console", lambda m: report.console_errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: report.page_errors.append(str(e)))

    try:
        # ---------- 步骤 1：看板签发 90% 通报 ----------
        print(f"\n=== {tag} 步骤1：稽核合格后签发 {B1} ===")
        page.goto(base + "/publish-board", wait_until="load")
        page.wait_for_selector('[data-testid="publish-board"]', timeout=15000)
        page.wait_for_selector('[data-testid="issue-original-90"]', timeout=15000)
        report.check("看板展示合成稽核合格记录", "合格" in tid(page, "audit-case").inner_text())
        report.check("看板内部区可见稽核原话（维护端）", "稽核原话密记" in tid(page, "internal-audit-words").inner_text())
        report.check("看板列出已核准 90% 统计", "90%" in tid(page, "stat-RPT-SYN-90").inner_text())
        page.screenshot(path=os.path.join(outdir, f"{tag}-01-board-init.png"), full_page=True)

        tid(page, "issue-original-90").click()
        page.wait_for_selector('[data-testid="timeline-B1"]', timeout=10000)
        wait_text(page, "board-bulletin-B1-summary", "90%")
        b1card = tid(page, "board-bulletin-B1")
        report.check("B1 编号正确", B1 in tid(page, "timeline-B1").inner_text())
        report.check("B1 汇总 90%", "90%" in tid(page, "board-bulletin-B1-summary").inner_text())
        declared = b1card.locator('[data-testid="scope-declared-count"]').first.inner_text()
        report.check("B1 原范围写明 2 卷", declared.strip() == "2", declared)
        yi_included = b1card.locator('[data-testid="scope-volume-VOL-YI"]').first.get_attribute("data-included")
        report.check("B1 原范围把乙卷误计为在范围内", yi_included == "true", yi_included)
        page.screenshot(path=os.path.join(outdir, f"{tag}-02-board-b1.png"), full_page=True)

        # ---------- 学校沿现有校样交付入口打开 ----------
        print(f"=== {tag} 学校从印制校样入口进入 ===")
        page.goto(base + "/print-proofs", wait_until="load")
        page.wait_for_selector(".data-table tbody tr", timeout=15000)
        preview_strong = page.locator('[aria-label="校样预览"] strong').first
        report.check("印制校样列表保留获准正文 strong 强调", PROOF_STRONG in preview_strong.inner_text())
        tid(page, "open-school-entry").click()
        page.wait_for_url("**/school?paper=EDITION-01**", timeout=10000)
        page.wait_for_selector('[data-testid="school-page"]', timeout=15000)

        proof_section = tid(page, "proof-section")
        report.check("学校页校样正文含 strong 强调", PROOF_STRONG in proof_section.locator("strong").first.inner_text())
        em_texts = proof_section.locator("em").all_inner_texts()
        report.check("学校页校样正文含 em 强调", any(PROOF_EM in t for t in em_texts), str(em_texts))
        page.wait_for_selector('[data-testid="current-bulletin"]', timeout=10000)
        report.check("学校页当次通报为 B1", B1 in tid(page, "current-bulletin-code").inner_text())
        report.check("学校页 B1 显示 90%", "90%" in tid(page, "current-bulletin-summary").inner_text())
        cur_scope = tid(page, "current-bulletin-scope")
        report.check("学校页 B1 范围含甲、乙", "甲卷" in cur_scope.inner_text() and "乙卷" in cur_scope.inner_text())
        report.check("学校页 B1 复查状态", "稽核合格" in tid(page, "current-bulletin-review-status").inner_text())
        leak_dom(report, page, "B1")

        # 记下通报回执
        tid(page, "record-current-receipt").click()
        page.wait_for_selector('[data-testid^="receipt-item-HR-"]', timeout=10000)
        receipt_code = tid(page, "bulletin-receipt-list").locator("li code").first.inner_text().strip()
        report.check("已登记通报回执编号", receipt_code.startswith("HR-EDITION-01-"), receipt_code)

        # 建原申请 + 甲在途签收
        tid(page, "create-application").click()
        page.wait_for_selector('[data-testid="application-panel"]', timeout=10000)
        report.check("原申请引用 B1", B1 in tid(page, "application-cited").inner_text())
        tid(page, "register-jia").click()
        page.wait_for_selector('[data-testid="application-history"]', timeout=10000)
        page.wait_for_timeout(300)
        report.check("甲卷已核验在途回执已登记", "已核验回执" in tid(page, "application-history").inner_text() and JIA_RECEIPT in tid(page, "application-history").inner_text())
        report.check("登记后按钮消失（不重复登记）", tid(page, "register-jia").count() == 0)

        b1_html_path = os.path.join(outdir, f"{tag}-school-delivery-B1.html")
        download_click(page, '[data-testid="download-delivery"]', b1_html_path, report, "B1 交付HTML")
        assert_html(
            report, b1_html_path,
            must_contain=["<strong>通报所载获准范围</strong>", "<em>更正范围生效后，按新通报范围重新核收</em>", "90%", B1, "获准校样正文"],
            must_not_contain=SECRET_TOKENS,
            label="B1",
        )
        page.screenshot(path=os.path.join(outdir, f"{tag}-03-school-b1-receipt.png"), full_page=True)

        # ---------- 步骤2：复查登记 + 60 拟稿 + 卷数更正 ----------
        print(f"=== {tag} 步骤2：复查登记 / 60 拟稿 / 卷数更正 ===")
        page.goto(base + "/publish-board", wait_until="load")
        page.wait_for_selector('[data-testid="register-review"]', timeout=10000)
        tid(page, "register-review").click()
        page.wait_for_selector('[data-testid="review-record"]', timeout=10000)
        report.check("主管登记需复查教务讨论", "需复查，教务讨论" in tid(page, "review-record").inner_text())
        report.check("看板内部保留讨论日期 2026-12-09", tid(page, "internal-discussion-date").inner_text().strip() == "2026-12-09")

        tid(page, "save-draft-60").click()
        page.wait_for_selector('[data-testid="stat-RPT-SYN-60"]', timeout=10000)
        stat60 = tid(page, "stat-RPT-SYN-60").inner_text()
        report.check("统计员保存拟稿 60%", "60%" in stat60 and "拟稿" in stat60, stat60)

        tid(page, "confirm-scope").click()
        page.wait_for_selector('[data-testid="corrected-scope-text"]', timeout=10000)
        scope_text = tid(page, "corrected-scope-text").inner_text()
        report.check("卷数更正范围仅甲卷、排除乙卷", "甲卷" in scope_text and "乙卷" in scope_text and "1 卷" in scope_text, scope_text)

        # ---------- 路径分支 ----------
        if path_kind == "A":
            print(f"=== {tag} 路径A：从校样交付入口（另一入口）发起范围更正 ===")
            page.goto(base + "/print-proofs", wait_until="load")
            page.wait_for_selector('[data-testid="start-correction-from-proof-entry"]', timeout=10000)
            tid(page, "start-correction-from-proof-entry").click()
            page.wait_for_url("**/publish-board**start=correction**", timeout=10000)
            page.wait_for_selector('[data-testid="correction-modal"]', timeout=10000)
            path_a_btn = tid(page, "choose-scope-correction").inner_text()
            report.check("更正弹窗标明入口为校样交付入口", "校样交付入口" in path_a_btn, path_a_btn)
            tid(page, "choose-scope-correction").click()
            page.wait_for_selector('[data-testid="timeline-B2"]', timeout=10000)
            wait_text(page, "board-bulletin-B2-summary", "暂停引用")
            b2card = tid(page, "board-bulletin-B2")
            report.check("B2 为范围更正通报", B2 in tid(page, "timeline-B2").inner_text())
            report.check("B2 百分比暂停引用", "暂停引用" in tid(page, "board-bulletin-B2-summary").inner_text())
            yi2 = b2card.locator('[data-testid="scope-volume-VOL-YI"]').first.get_attribute("data-included")
            jia2 = b2card.locator('[data-testid="scope-volume-VOL-JIA"]').first.get_attribute("data-included")
            report.check("B2 范围甲在范围内", jia2 == "true", jia2)
            report.check("B2 范围乙排除", yi2 == "false", yi2)
            b1_badge = tid(page, "timeline-B1").locator(".badge").first.inner_text()
            report.check("B1 转为历史留存", "历史" in b1_badge, b1_badge)
            page.screenshot(path=os.path.join(outdir, f"{tag}-04-board-b2.png"), full_page=True)
        else:
            print(f"=== {tag} 路径B：先停用原通报 ===")
            page.goto(base + "/publish-board", wait_until="load")
            page.wait_for_selector('[data-testid="open-correction"]', timeout=10000)
            tid(page, "open-correction").click()
            page.wait_for_selector('[data-testid="correction-modal"]', timeout=10000)
            tid(page, "choose-deactivate").click()
            page.wait_for_selector('[data-testid="b1-deactivated-note"]', timeout=10000)
            b1_badge = tid(page, "timeline-B1").locator(".badge").first.inner_text()
            report.check("B1 徽章为已停用", "已停用" in b1_badge, b1_badge)
            report.check("看板展示停用说明", "暂停" in tid(page, "b1-deactivated-note").inner_text())
            page.screenshot(path=os.path.join(outdir, f"{tag}-04-board-deactivated.png"), full_page=True)

        # 统计报表同时列示 90 已核准与 60 拟稿
        page.goto(base + "/report", wait_until="load")
        page.wait_for_selector('[data-module="report"]', timeout=15000)
        row90 = page.locator("tr", has_text="RPT-SYN-90").first
        row60 = page.locator("tr", has_text="RPT-SYN-60").first
        report.check("统计报表列 RPT-SYN-90 且已核准", row90.count() == 1 and "已核准" in row90.inner_text())
        report.check("统计报表列 RPT-SYN-60 且为拟稿", row60.count() == 1 and "拟稿" in row60.inner_text() and "已核准" not in row60.inner_text().split("RPT-SYN-60")[-1][:40])

        # ---------- 学校重新打开通报并实际办理 ----------
        print(f"=== {tag} 学校重新打开通报并持原申请办理甲乙 ===")
        page.goto(base + "/school?paper=EDITION-01", wait_until="load")
        page.wait_for_selector('[data-testid="school-page"]', timeout=15000)
        leak_dom(report, page, f"{path_kind}-mid")

        if path_kind == "A":
            report.check("阶段标签=范围更正", "范围更正" in tid(page, "stage-label").inner_text())
            report.check("当次通报为 B2", B2 in tid(page, "current-bulletin-code").inner_text())
            report.check("B2 学校页显示暂停引用", "暂停引用" in tid(page, "current-bulletin-summary").inner_text())
            cur = tid(page, "current-bulletin")
            report.check("学校页 B2 甲在范围", cur.locator('[data-testid="scope-volume-VOL-JIA"]').first.get_attribute("data-included") == "true")
            report.check("学校页 B2 乙排除", cur.locator('[data-testid="scope-volume-VOL-YI"]').first.get_attribute("data-included") == "false")
            mid_html = os.path.join(outdir, f"{tag}-school-delivery-B2.html")
            download_click(page, '[data-testid="download-delivery"]', mid_html, report, "B2 交付HTML")
            assert_html(
                report, mid_html,
                must_contain=["<strong>通报所载获准范围</strong>", B2, "暂停引用", B1, "90%"],
                must_not_contain=SECRET_TOKENS,
                label="B2",
            )

            tid(page, "reprocess").click()
            expect(tid(page, "application-status")).to_contain_text("已办结", timeout=10000)
            report.check("A: 原申请办结", tid(page, "application-status").inner_text().strip() == "已办结")
            report.check("A: 累计计入 1 卷", tid(page, "application-total").inner_text().strip() == "1")
            jia_res = tid(page, "line-result-VOL-JIA").inner_text()
            yi_res = tid(page, "line-result-VOL-YI").inner_text()
            report.check("A: 甲按原申请单办结且凭原回执", "原申请单办结" in jia_res and JIA_RECEIPT in jia_res, jia_res)
            report.check("A: 乙未计入（范围外）", "范围外" in yi_res and B2 in yi_res, yi_res)
            counts = tid(page, "counts").inner_text()
            report.check("A: 计数 甲1 乙0", "甲卷计入 1 次" in counts and "乙卷计入 0 次" in counts, counts)
            page.screenshot(path=os.path.join(outdir, f"{tag}-05-school-a-done.png"), full_page=True)
        else:
            report.check("阶段标签=已停用暂停", "已停用" in tid(page, "stage-label").inner_text())
            report.check("学校看到暂停提示横幅", tid(page, "pause-banner").is_visible() and "暂停提示" in tid(page, "pause-banner").inner_text())
            report.check("当次展示停用的 B1", B1 in tid(page, "current-bulletin-code").inner_text())
            mid_html = os.path.join(outdir, f"{tag}-school-delivery-paused.html")
            download_click(page, '[data-testid="download-delivery"]', mid_html, report, "暂停阶段交付HTML")
            assert_html(
                report, mid_html,
                must_contain=["<strong>通报所载获准范围</strong>", "暂停提示", B1],
                must_not_contain=SECRET_TOKENS,
                label="paused",
            )

            tid(page, "reprocess").click()
            expect(tid(page, "application-status")).to_contain_text("暂挂", timeout=10000)
            report.check("B: 原申请状态暂挂", tid(page, "application-status").inner_text().strip() == "暂挂")
            report.check("B: 暂挂时计入 0", tid(page, "application-total").inner_text().strip() == "0")
            jia_res = tid(page, "line-result-VOL-JIA").inner_text()
            yi_res = tid(page, "line-result-VOL-YI").inner_text()
            report.check("B: 留住甲已核验回执但暂挂、不新发结果", "留存" in jia_res and JIA_RECEIPT in jia_res and "暂挂" in jia_res, jia_res)
            report.check("B: 乙被暂挂挡住未计", "暂挂" in yi_res, yi_res)
            counts = tid(page, "counts").inner_text()
            report.check("B: 计数 甲0 乙0", "甲卷计入 0 次" in counts and "乙卷计入 0 次" in counts, counts)
            report.check("B: 续办按钮在暂挂时可见", tid(page, "resume").is_visible())
            tid(page, "resume").click()
            wait_text(page, "sd-message", "尚未核准")
            report.check("B: B3 未核准前续办被拒绝", "尚未核准" in tid(page, "sd-message").inner_text())
            page.screenshot(path=os.path.join(outdir, f"{tag}-05-school-b-suspended.png"), full_page=True)

        # ---------- 教务端收到甲签收 + 签发 B3 ----------
        print(f"=== {tag} 收到甲签收并核准 60%+范围签发 B3 ===")
        page.goto(base + "/publish-board", wait_until="load")
        page.wait_for_selector('[data-testid="mark-jia-arrived"]', timeout=10000)
        tid(page, "mark-jia-arrived").click()
        page.wait_for_selector(f'[data-testid="sign-{JIA_RECEIPT}"]', timeout=10000)
        page.wait_for_timeout(300)
        sign_row = tid(page, f"sign-{JIA_RECEIPT}").inner_text()
        report.check("教务端确认收到甲签收", "已到达" in sign_row, sign_row)

        page.wait_for_selector('[data-testid="issue-full-revision"]', timeout=10000)
        tid(page, "issue-full-revision").click()
        page.wait_for_selector('[data-testid="timeline-B3"]', timeout=10000)
        wait_text(page, "board-bulletin-B3-summary", "60%")
        report.check("B3 修订通报含 60% 已核准", "60%" in tid(page, "board-bulletin-B3-summary").inner_text())
        report.check("B3 复查状态=恢复办理", "恢复办理" in tid(page, "board-bulletin-B3-review-status").inner_text())
        stat60_final = tid(page, "stat-RPT-SYN-60").inner_text()
        report.check("统计报表 60% 转为已核准", "已核准" in stat60_final, stat60_final)
        page.screenshot(path=os.path.join(outdir, f"{tag}-06-board-b3.png"), full_page=True)

        # ---------- 学校按新通报恢复 ----------
        print(f"=== {tag} 学校按 B3 恢复办理并核对甲只记一次 ===")
        page.goto(base + "/school?paper=EDITION-01", wait_until="load")
        page.wait_for_selector('[data-testid="school-page"]', timeout=15000)
        leak_dom(report, page, "final")
        report.check("最终阶段标签=恢复办理", "恢复办理" in tid(page, "stage-label").inner_text())
        report.check("当次通报为 B3", B3 in tid(page, "current-bulletin-code").inner_text())
        report.check("学校页 B3 显示 60%", "60%" in tid(page, "current-bulletin-summary").inner_text())
        cur3 = tid(page, "current-bulletin")
        report.check("B3 甲在范围", cur3.locator('[data-testid="scope-volume-VOL-JIA"]').first.get_attribute("data-included") == "true")
        report.check("B3 乙排除", cur3.locator('[data-testid="scope-volume-VOL-YI"]').first.get_attribute("data-included") == "false")

        if path_kind == "B":
            tid(page, "resume").click()
            expect(tid(page, "application-status")).to_contain_text("已办结", timeout=10000)
            jia_final = tid(page, "line-result-VOL-JIA").inner_text()
            yi_final = tid(page, "line-result-VOL-YI").inner_text()
            report.check("B: 凭同一原申请续办甲办结", "续办办结" in jia_final and JIA_RECEIPT in jia_final, jia_final)
            report.check("B: 甲只记一次（累计1）", tid(page, "application-total").inner_text().strip() == "1")
            report.check("B: 乙按 B3 排除且未借恢复补入", "范围外" in yi_final and B3 in yi_final, yi_final)
        else:
            report.check("A: 申请保持已办结", tid(page, "application-status").inner_text().strip() == "已办结")
            jia_final = tid(page, "line-result-VOL-JIA").inner_text()
            yi_final = tid(page, "line-result-VOL-YI").inner_text()
            report.check("A: 甲原单办结仍只计一次", "原申请单办结" in jia_final and tid(page, "application-total").inner_text().strip() == "1", jia_final)
            report.check("A: 乙仍范围外", "范围外" in yi_final)
        counts_final = tid(page, "counts").inner_text()
        report.check("最终计数 甲1 乙0", "甲卷计入 1 次" in counts_final and "乙卷计入 0 次" in counts_final, counts_final)
        page.screenshot(path=os.path.join(outdir, f"{tag}-07-school-final.png"), full_page=True)

        final_html = os.path.join(outdir, f"{tag}-school-delivery-final.html")
        download_click(page, '[data-testid="download-delivery"]', final_html, report, "最终交付HTML")
        assert_html(
            report, final_html,
            must_contain=["<strong>通报所载获准范围</strong>", "<em>更正范围生效后，按新通报范围重新核收</em>", "60%", B3, "恢复办理", B1, "90%", "school-bulletin"],
            must_not_contain=SECRET_TOKENS,
            label="final",
        )

        # ---------- 旧回执回查当时 90% 原文 ----------
        print(f"=== {tag} 旧回执回查 B1 原文 ===")
        tid(page, f"receipt-view-{receipt_code}").click()
        page.wait_for_selector('[data-testid="snapshot-modal"]', timeout=10000)
        modal = tid(page, "modal-bulletin")
        report.check("回执弹窗指向 B1 原文", B1 in tid(page, "modal-bulletin-code").inner_text())
        report.check("回执原文仍为 90%", "90%" in tid(page, "modal-bulletin-summary").inner_text())
        modal_yi = modal.locator('[data-testid="scope-volume-VOL-YI"]').first.get_attribute("data-included")
        report.check("回执原文保留原范围（乙当时计入=true）", modal_yi == "true", modal_yi)
        modal_text = tid(page, "snapshot-modal").inner_text()
        report.check("回执冻结原文不含后来的 60%", "60%" not in modal_text)
        leak_dom(report, page, "receipt-modal")
        tid(page, "close-snapshot").click()
        page.wait_for_selector('[data-testid="snapshot-modal"]', state="detached", timeout=10000)

        tid(page, "history-view-B1").click()
        page.wait_for_selector('[data-testid="snapshot-modal"]', timeout=10000)
        report.check("历史列表可回查 B1", B1 in tid(page, "modal-bulletin-code").inner_text())
        tid(page, "close-snapshot").click()

        # ---------- 现有校样交付入口下载的 HTML 也附通报 ----------
        print(f"=== {tag} 核对印制校样入口下载 HTML ===")
        page.goto(base + "/print-proofs", wait_until="load")
        page.wait_for_selector(".delivery-bar button[type=submit]", timeout=10000)
        proof_html_path = os.path.join(outdir, f"{tag}-proof-EDITION-01.html")
        download_click(page, ".delivery-bar button[type=submit]", proof_html_path, report, "印制校样下载HTML")
        assert_html(
            report, proof_html_path,
            must_contain=["<strong>通报所载获准范围</strong>", "school-bulletin", "60%", B3],
            must_not_contain=SECRET_TOKENS,
            label="proof-entry",
        )

        # 控制台错误（favicon 已内联，不应有资源 404；pageerror 一律失败）
        real_console_errors = [e for e in report.console_errors if "favicon" not in e]
        report.check("浏览器无未捕获页面异常", not report.page_errors, report.page_errors)
        report.check("浏览器控制台无错误资源/脚本", not real_console_errors, real_console_errors[:3])

    except Exception as exc:  # noqa: BLE001
        report.check(f"场景执行异常: {exc}", False, repr(exc))
        try:
            page.screenshot(path=os.path.join(outdir, f"{tag}-ERROR.png"), full_page=True)
        except Exception:
            pass
    finally:
        context.close()
        browser.close()

    report_path = os.path.join(outdir, f"report-{tag}.json")
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(
            {
                "tag": tag,
                "base": base,
                "path": path_kind,
                "ok": report.ok,
                "checks": report.checks,
                "page_errors": report.page_errors,
                "console_errors": report.console_errors,
                "downloads": report.downloads,
            },
            f,
            ensure_ascii=False,
            indent=2,
        )
    print(f"\n{tag} 结果：{'ALL PASS' if report.ok else 'HAS FAILURES'}（{sum(1 for c in report.checks if c['ok'])}/{len(report.checks)} 通过）报告 {report_path}")
    return report.ok


def standalone_smoke(pw, base, outdir, executable):
    """独立 school.html 交付入口（印次 public/school.html）全新上下文冒烟。"""
    tag = "standalone-school-html"
    report = Report(tag)
    browser = pw.chromium.launch(executable_path=executable, args=["--no-sandbox", "--disable-dev-shm-usage"])
    context = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = context.new_page()
    page.on("pageerror", lambda e: report.page_errors.append(str(e)))
    try:
        page.goto(base + "/school.html", wait_until="load")
        page.wait_for_selector('[data-testid="school-page"]', timeout=15000)
        page.wait_for_selector('[data-testid="proof-body"]', timeout=15000)
        report.check("school.html 独立入口渲染校样强调", PROOF_STRONG in page.locator("[data-testid=proof-section] strong").first.inner_text())
        report.check("全新上下文初始无通报空态", tid(page, "no-bulletin").count() == 1)
        body = page.inner_text("body")
        for token in SECRET_TOKENS:
            report.check(f"school.html DOM 无「{token}」", token not in body)
        page.screenshot(path=os.path.join(outdir, "standalone-school-html.png"), full_page=True)
    except Exception as exc:  # noqa: BLE001
        report.check(f"独立入口异常: {exc}", False, repr(exc))
    finally:
        context.close()
        browser.close()
    path = os.path.join(outdir, "report-standalone.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"tag": tag, "ok": report.ok, "checks": report.checks, "page_errors": report.page_errors}, f, ensure_ascii=False, indent=2)
    print(f"\nstandalone school.html：{'ALL PASS' if report.ok else 'HAS FAILURES'}")
    return report.ok


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:5173")
    ap.add_argument("--paths", default="A,B")
    ap.add_argument("--out", default="/workspace/verify/artifacts")
    ap.add_argument("--tag-prefix", default="dev")
    ap.add_argument("--executable", default="/usr/bin/chromium")
    ap.add_argument("--standalone", action="store_true")
    args = ap.parse_args()

    os.makedirs(args.out, exist_ok=True)
    results = []
    with sync_playwright() as pw:
        for kind in [p.strip() for p in args.paths.split(",") if p.strip()]:
            tag = f"{args.tag_prefix}-path{kind}"
            results.append(run_path(pw, args.base, kind, args.out, tag, args.executable))
        if args.standalone:
            results.append(standalone_smoke(pw, args.base, args.out, args.executable))
    print("\n========== 汇总 ==========")
    for kind, ok in zip([p.strip() for p in args.paths.split(",") if p.strip()] + (["standalone"] if args.standalone else []), results):
        print(f"  {kind}: {'PASS' if ok else 'FAIL'}")
    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
