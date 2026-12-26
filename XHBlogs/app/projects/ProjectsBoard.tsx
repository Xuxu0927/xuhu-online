"use client";
import type {Project} from '@/data/projects';
import PageHeader from '@/components/PageHeader';
import PublicMasonry,{MasonryItem} from '@/components/PublicMasonry';
import {useSiteData} from "@/components/SiteConfigProvider";

import { useState, useMemo } from 'react';




export default function ProjectsBoard({projectsData}:{projectsData:Project[]}) {
  const {config:siteConfig}=useSiteData();

  const [searchQuery, setSearchQuery] = useState("");

  // 搜索过滤逻辑
  const filteredProjects = useMemo(() => {
    if (searchQuery.trim() === "") return projectsData;
    const query = searchQuery.trim().toLowerCase();

    return projectsData.filter(project =>
      project.name.toLowerCase().includes(query) ||
      project.description.toLowerCase().includes(query) ||
      project.tags.some(tag => tag.toLowerCase().includes(query))
    );
  }, [searchQuery, projectsData]);

  return (
    <div className="page-shell">

      <PageHeader title={siteConfig.projectsTitle} search={<input type="search" aria-label="搜索项目" placeholder="搜索项目名称、描述或技术栈…" value={searchQuery} onChange={event=>setSearchQuery(event.target.value)}/>}/>

      {!filteredProjects.length&&<p role="status" className="py-6 text-slate-600 dark:text-slate-300">{searchQuery.trim()?'没有匹配的项目':'暂无项目'}</p>}
      {(['mine','other'] as const).filter(category=>filteredProjects.some(project=>(project.category||'mine')===category)).map(category=><section key={category} aria-labelledby={`projects-${category}`} className="mb-10">
      <h2 id={`projects-${category}`} className="mb-5 text-xl md:text-2xl font-bold text-slate-900 dark:text-slate-100">{category==='mine'?'我的项目':'其他项目'}</h2>
      <PublicMasonry className="public-masonry-projects">
          {filteredProjects.filter(project=>(project.category||'mine')===category).map((project) => (
            <MasonryItem key={project.id}>
              <a
                id={`project-${project.id}`} href={project.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="public-card block rounded-3xl bg-white/60 dark:bg-slate-800/50 backdrop-blur-xl border border-white/40 dark:border-white/10 shadow-xl overflow-hidden group relative p-6 md:p-8"
              >
                {/* 装饰性光晕 */}
                <div className="absolute -top-10 -right-10 w-32 h-32 bg-indigo-500/10 rounded-full blur-2xl group-hover:bg-indigo-500/20 transition-colors duration-700"></div>

                <div className="flex items-start justify-between mb-4 relative z-10">
                  <div className="flex items-center gap-4">
                    <span className="text-4xl">{project.icon}</span>
                    <h3 className="text-2xl font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      {project.name}
                    </h3>
                  </div>
                  {/* GitHub 图标 */}
                  <svg className="w-8 h-8 text-slate-400 group-hover:text-slate-800 dark:group-hover:text-white transition-colors flex-shrink-0" fill="currentColor" viewBox="0 0 24 24">
                    <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.462-1.11-1.462-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0112 6.836c.85.004 1.705.114 2.504.336 1.909-1.294 2.747-1.025 2.747-1.025.546 1.379.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48C19.138 20.161 22 16.418 22 12c0-5.523-4.477-10-10-10z" />
                  </svg>
                </div>

                <p className="text-sm text-slate-700 dark:text-slate-300 font-serif leading-relaxed whitespace-pre-wrap break-words mb-6 relative z-10">
                  {project.description}
                </p>

                <div className="flex flex-wrap gap-2 relative z-10 mt-auto">
                  {project.tags.map(tag => (
                    <span key={tag} className="text-[10px] font-bold tracking-wider uppercase text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-3 py-1 rounded-md shadow-sm border border-indigo-500/20">
                      {tag}
                    </span>
                  ))}
                </div>
              </a>
            </MasonryItem>
          ))}


      </PublicMasonry>
      </section>)}

    </div>
  );
}
