'use strict';
(async () => {
  const $ = id => document.getElementById(id);
  const status = message => { $('status').textContent = message };
  const ensure = condition => { if (!condition) throw Error('check') };
  const owner = 'TXBzGBtKS8GD9FQFTh9YtDkxZzTpHD2dr4';
  const phones = [owner, 'TW7Za6NfqxSRd4LJJSyC2ETXF6Gt1SxLH3'];
  const first = 'TJkNdrcUet3M9dyB4ATC2QuAVFJX9nnnnn';
  const token = '41a614f803b6fd780986a42c78ec9c7f77e6ded13c';
  const button = $('sign');
  const url = location.href;
  const hex = (s, n) => typeof s === 'string' && s.length === n && /^[a-f0-9]+$/.test(s);
  const clone = v => JSON.parse(JSON.stringify(v));
  const provider = () => window.tron || window.tronLink;
  if (location.protocol !== 'https:' || location.username || location.password)
    return status('网址不安全，请从原审核消息打开 HTTPS 签名页。');
  const page = location.origin + location.pathname;
  if (window.top !== window) {
    // Require a user gesture to leave an embedded view. Never sign inside a frame.
    let target = page;
    try { target += readFragment(location.hash) } catch { /* The top-level view offers manual import. */ }
    $('open').textContent = '单独打开签名页';
    $('open').target = '_top';
    $('open').href = target;
    $('open').hidden = false;
    return status('此页被嵌入，无法直接签名。如按钮无效，请在 TronLink「发现」浏览器粘贴完整签名链接。');
  }
  // Some wallet browsers reuse a tab and deliver the fragment after the initial load.
  window.addEventListener('hashchange', () => {
    if (location.href !== url) location.reload();
  });
  // Ignore wallet navigation metadata. Only a single fragment can supply a transaction.
  function readFragment(hash) {
    ensure(hash.length <= 2048);
    const decoded = decodeURIComponent(hash);
    const match = /^(#v[12]\.[a-zA-Z0-9_-]{1,960})(?:[?&][a-zA-Z0-9_.-]+=[^#]*)?$/.exec(decoded);
    ensure(match);
    return match[1];
  }
  function offerImport(message) {
    status(message + '\n在外部浏览器点「复制完整签名链接」，再回到这里粘贴。');
    $('import').hidden = false;
    $('load').onclick = async () => {
      const input = $('link');
      const text = input.value.trim();
      input.value = '';
      let fragment;
      try {
        const link = new URL(text);
        ensure(link.protocol === 'https:' && !link.username && !link.password && link.origin === location.origin &&
          link.pathname.replace(/\/index\.html$/,'/') === location.pathname.replace(/\/index\.html$/,'/'));
        fragment = readFragment(link.hash);
      } catch {
        return status('链接不匹配。请粘贴本网站的完整原链接，包含 #v1. 后的全部内容。');
      }
      $('import').hidden = true;
      // Parse in memory. Never navigate to pasted input or add it to the query string.
      await start(fragment);
    };
  }
  if (!location.hash) return offerImport('没有收到交易数据。');
  await start(location.hash);
  async function start(fragment) {
    let payload, id, expires;
    try {
      fragment = readFragment(fragment);
      payload = JSON.parse(atob(fragment.slice(4).replace(/-/g,'+').replace(/_/g,'/')));
      const legacy = fragment.startsWith('#v1.');
      ensure(Array.isArray(payload) && payload.length === (legacy ? 8 : 9));
      const [coin, to, amount, bytes, hash, time, raw, sig] = payload;
      ensure(['TRX','USDT'].includes(coin) && typeof to === 'string' && /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(to));
      ensure(typeof amount === 'string' && /^[1-9]\d{0,15}$/.test(amount) && Number.isSafeInteger(Number(amount)));
      ensure(hex(bytes,4) && hex(hash,16) && Number.isSafeInteger(time) && time <= Date.now()+90000);
      // V1 has a fixed 30-minute lifetime. V2 carries the original signed deadline.
      expires = legacy ? time + 1800000 : payload[8];
      ensure(Number.isSafeInteger(expires) && (legacy || expires === time + 10800000));
      ensure(typeof raw === 'string' && /^(?:[0-9a-f]{2}){100,240}$/.test(raw) && hex(sig,130));
    } catch { return offerImport('交易数据不完整或格式无效。') }
    const [coin, to, amount, bytes, hash, time, raw, sig] = payload;
    try {
      const digest = await crypto.subtle.digest('SHA-256',Uint8Array.from(raw.match(/../g), h => parseInt(h,16)));
      id = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2,'0')).join('');
    } catch { return status('当前浏览器无法核验交易哈希。请更新 TronLink 后重新打开。') }
    const marker = 'submitted:' + id;
    const attempted = () => {
      try { return !!localStorage.getItem(marker) } catch { return false }
    };
    const unknown = '提交结果待核对，请等待区块监听回调，勿重复打款。';
    const expired = '签名已到期，请核对链上结果，勿另行打款。';
    if (attempted()) return status(unknown);
    if (expires <= Date.now()) return status(expired);
    for (let i=0; i<12 && !provider(); i++) await new Promise(r => setTimeout(r,100));
    if (!provider()) {
      // A fresh navigation even if the wallet ignores fragments when matching open tabs.
      // Only random bytes enter HTTP logs. Escape '#' at the JSON layer for deep-link parsers.
      const nonce = Array.from(crypto.getRandomValues(new Uint8Array(8)), n => n.toString(16).padStart(2,'0')).join('');
      const request = JSON.stringify({
        action:'open',protocol:'TronLink',version:'1.0',url:page+'?open='+nonce+fragment
      }).replace('#','\\u0023');
      $('open').href = 'tronlinkoutside://pull.activity?param=' + encodeURIComponent(request);
      $('open').hidden = $('copy').hidden = false;
      $('copy').onclick = async () => {
        try { await navigator.clipboard.writeText(page+(fragment.startsWith('#v2.')?'?v=4':'')+fragment); status('已复制。请回到 TronLink，在签名页粘贴链接并点「加载交易」。') }
        catch { status('请手动复制包含 # 后全部内容的链接至 TronLink 浏览器。') }
      };
      return status('请在 TronLink 中打开并核对交易。链接包含首签，请勿转发。');
    }

    // Only the fixed mainnet transfer templates are accepted. No arbitrary contract calls.
    function transaction(web) {
      const src = web.address.toHex(owner).toLowerCase();
      const dst = web.address.toHex(to).toLowerCase();
      ensure(web.address.fromHex(dst) === to && ![src, token, '41'+'00'.repeat(20)].includes(dst));
      const trx = coin === 'TRX';
      const type = trx ? 'TransferContract' : 'TriggerSmartContract';
      const value = trx ? {owner_address:src, to_address:dst, amount:Number(amount)} :
        {owner_address:src, contract_address:token, data:'a9059cbb'+dst.slice(2).padStart(64,'0')+BigInt(amount).toString(16).padStart(64,'0')};
      const data = {ref_block_bytes:bytes, ref_block_hash:hash, timestamp:time, expiration:expires,
        contract:[{type, Permission_id:2, parameter:{type_url:'type.googleapis.com/protocol.'+type, value}}]};
      if (!trx) data.fee_limit = 30000000;
      const tx = {visible:false, txID:id, raw_data:data, raw_data_hex:raw, signature:[sig]};
      ensure(web.utils.transaction.txCheck(tx) === true);
      return tx;
    }
    function current(web, phone) {
      ensure(location.href === url && Date.now() < expires && phones.includes(phone) &&
        web.defaultAddress.base58 === phone && (provider().tronWeb || window.tronWeb) === web &&
        /^https:\/\/api\.(trongrid|tronstack)\.io\/?$/.test(web.fullNode.host));
    }
    async function verify(web, tx, phone) {
      current(web,phone);
      const base58 = a => hex(a?.toLowerCase(),42) ? web.address.fromHex(a) : a;
      const response = await web.trx.getSignWeight(clone(tx),2);
      const decoded = response.transaction.transaction;
      ensure(decoded.txID === id && decoded.raw_data_hex.toLowerCase() === raw);
      const group = response.permission;
      ensure(group.id === 2 && group.threshold === 3 && group.operations.toLowerCase() === '02000080'+'00'.repeat(28));
      const keys = group.keys;
      ensure(keys.length === 3 && [first,...phones].every(a =>
        keys.some(k => base58(k.address) === a && k.weight === (a === first ? 2 : 1))));
      const approved = response.approved_list.map(base58);
      const full = tx.signature.length === 2;
      ensure(approved.includes(first) && approved.length === tx.signature.length && response.current_weight === (full ? 3 : 2));
      const code = response.result.code;
      ensure(full ? approved.includes(phone) && (!code || code === 'ENOUGH_PERMISSION') : code === 'NOT_ENOUGH_PERMISSION');
      current(web,phone);
    }
    let reviewedBy;
    button.hidden = false;
    status('请切换到主网，使用授权钱包连接。连接后可核对金额、地址和交易哈希。');
    button.onclick = async () => {
      if (button.disabled || button.hidden) return;
      button.disabled = true;
      let submitted = false;
      try {
        if (attempted()) { button.hidden = true; return status(unknown) }
        const p = provider();
        if (!(p.tronWeb || window.tronWeb)?.defaultAddress?.base58)
          await p.request({method:window.tron ? 'eth_requestAccounts' : 'tron_requestAccounts'});
        const web = p.tronWeb || window.tronWeb;
        const phone = web.defaultAddress.base58;
        current(web,phone);
        const tx = transaction(web);
        status('正在核对首签和多签权限…');
        await verify(web,tx,phone);
        if (!reviewedBy) {
          reviewedBy = phone;
          const n = BigInt(amount);
          $('amount').textContent = (n/1000000n)+'.'+String(n%1000000n).padStart(6,'0')+' '+coin;
          $('to').textContent = to;
          $('owner').textContent = owner;
          $('hash').textContent = id;
          $('expires').textContent = new Date(expires).toLocaleString();
          $('review').hidden = false;
          button.textContent = '核对无误，签名并广播';
          return status('请与审核群原单逐项核对。钱包确认后将直接广播，无法撤销。');
        }
        ensure(reviewedBy === phone && !attempted());
        status('请在钱包中核对交易并确认签名…');
        const signed = await web.trx.multiSign(clone(tx),undefined,2);
        ensure(signed.txID === id && signed.raw_data_hex.toLowerCase() === raw &&
          signed.signature.length === 2 && signed.signature[0] === sig && hex(signed.signature[1],130));
        // Only copy the additional signature. Never forward a wallet-supplied replacement contract.
        tx.signature.push(signed.signature[1]);
        await verify(web,tx,phone);
        current(web,phone);
        ensure(!attempted());
        submitted = true;
        button.hidden = true;
        try { localStorage.setItem(marker,'1') } catch { /* Storage can be disabled in wallet browsers. */ }
        status('正在向主网提交，请勿重复操作…');
        const ack = await web.trx.sendRawTransaction(tx);
        status(ack.result === true && (!ack.txid || ack.txid === id) ? '已提交，等待链上确认。' : unknown);
      } catch {
        if (submitted || attempted()) { button.hidden = true; return status(unknown) }
        if (Date.now() >= expires) { button.hidden = true; return status(expired) }
        reviewedBy = null;
        $('review').hidden = true;
        button.textContent = '重新连接并核对';
        status('已取消或校验未通过。请检查链接、主网节点和授权钱包。若钱包已签名，请先核对链上记录。');
      } finally { button.disabled = false }
    };
  }
})();
