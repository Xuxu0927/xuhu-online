import type {ReactNode} from 'react';
export default function PageHeader({title,tools,search}:{title:string;tools?:ReactNode;search?:ReactNode}){
 return <header className="page-header" data-testid="page-header"><h1>{title}</h1>{tools&&<div className="page-header-tools">{tools}</div>}{search&&<div className="page-header-search">{search}</div>}</header>;
}
