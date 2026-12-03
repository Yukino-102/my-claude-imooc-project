import { Icon } from '../components/Icon'
import { PageHeader } from '../components/ui'

export function AboutScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="subpage">
      <PageHeader title="关于" onBack={onBack} />

      <div className="subpage-body about">
        <div className="about-brand">
          <span className="brand-seal is-large" aria-hidden="true">
            账
          </span>
          <h1>每日账本</h1>
          <p>每天 5 秒记一笔。</p>
          <span className="about-version">版本 1.0.1</span>
        </div>

        <section className="panel">
          <h2>我们在意的三件事</h2>
          <div className="about-list">
            <div>
              <span className="about-num">快</span>
              <div>
                <b>记得快</b>
                <p>数字键盘常驻，分类一屏可选，3 次点击完成一笔。</p>
              </div>
            </div>
            <div>
              <span className="about-num">清</span>
              <div>
                <b>看得清</b>
                <p>今天花了多少、本月还剩多少、钱主要花在哪。</p>
              </div>
            </div>
            <div>
              <span className="about-num">稳</span>
              <div>
                <b>存得稳</b>
                <p>数据保存在本机，随时可导出，不锁定、不上传。</p>
              </div>
            </div>
          </div>
        </section>

        <section className="panel">
          <h2>隐私说明</h2>
          <ul className="about-bullets">
            <li>账号与账本数据只存储在当前浏览器的本地数据库中。</li>
            <li>本机账号使用用户名 + 密码登录，密码只保存为加盐哈希，不保存明文。</li>
            <li>账号与账单都不上传；不支持跨设备登录，换设备请使用导出 / 导入。</li>
            <li>无广告、无社交、无理财导流。</li>
            <li>清理浏览器数据前，请先在「数据管理」中导出备份。</li>
          </ul>
          <p className="about-quote">
            <Icon name="shield" size={15} />
            这是一本只属于你的账。
          </p>
        </section>

        <p className="hint about-foot">灵感来自「每日账本」产品需求文档 · 2026</p>
      </div>
    </div>
  )
}
