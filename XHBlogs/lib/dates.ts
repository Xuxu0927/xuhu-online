const localPattern = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/;

function validCalendar(value: string): boolean {
 const match = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/);
 if (!match) return false;
 const [,y,m,d,h='00',minute='00',s='00'] = match;
 const year=Number(y),month=Number(m),day=Number(d);
 const check=new Date(`${y}-${m}-${d}T00:00:00Z`);
 return year>0 && check.getUTCFullYear()===year && check.getUTCMonth()+1===month && check.getUTCDate()===day && Number(h)<24 && Number(minute)<60 && Number(s)<60;
}

/** Dates without an offset are legacy Beijing wall-clock values. */
export function toBeijingDateTimeLocal(value: unknown): string {
 if(typeof value!=='string' || !validCalendar(value)) return '';
 if(localPattern.test(value)) return `${value.slice(0,10)}T${value.length>10?value.slice(11,16):'00:00'}`;
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return '';
 const date=new Date(value);
 if(Number.isNaN(date.getTime())) return '';
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date);
 const get=(type:string)=>parts.find(part=>part.type===type)?.value;
 return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

export function fromBeijingDateTimeLocal(value: string): string {
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) || !validCalendar(value)) throw new Error('请选择有效的北京时间。');
 return `${value}:00+08:00`;
}

export function formatArticleDate(value: unknown): string {
 const local=toBeijingDateTimeLocal(value);
 if(!local) return '未设置';
 return `${local.slice(0,4)}年${local.slice(5,7)}月${local.slice(8,10)}日`;
}

export function formatWritingDate(value: unknown): string {
 const local=toBeijingDateTimeLocal(value);
 if(!local) return '未设置';
 return `${formatArticleDate(value)}${typeof value==='string' && value.length===10?'':` ${local.slice(11,16)}`}`;
}
