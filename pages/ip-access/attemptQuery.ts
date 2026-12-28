/**
 * 一个搜索框同时找 IP 和用户名：带点或冒号、只由地址字符组成的词是 IP（段也行），一到三位数字当作
 * IP 开头，其余是用户名。空格隔开两个词就是两样都要对上。
 */
export function parseAttemptQuery(query: string): { ip: string; username: string } {
  let ip = "";
  const names: string[] = [];
  for (const word of query.split(/\s+/).filter(Boolean)) {
    const address = /^[\da-f.:/]*[.:][\da-f.:/]*$/i.test(word) || /^\d{1,3}$/.test(word);
    if (address && !ip) ip = word;
    else names.push(word);
  }
  return { ip, username: names.join(" ") };
}
