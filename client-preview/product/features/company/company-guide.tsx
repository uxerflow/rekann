import { useState } from 'react'
import type { CompanyData } from '../../server/company'
import type { GuideQuestion } from '../../shared/company'
import { Button, Field, Notice } from '../../components/ui'
import { messageOf } from '../../lib/api'
import type { CompanyMutation } from './company-screen'
import { CompanyDialog, CompanyIcon, EmptyCompany } from './company-ui'
export function CompanyGuide({
  company,
  mutate,
  busy,
}: {
  company: CompanyData
  mutate: CompanyMutation
  busy: boolean
}) {
  const [topic, setTopic] = useState(''),
    [draft, setDraft] = useState<GuideQuestion | null>(null),
    [remove, setRemove] = useState<GuideQuestion | null>(null),
    [topicAction, setTopicAction] = useState<'add' | 'rename' | 'delete' | null>(null),
    [name, setName] = useState(''),
    [targetTopic, setTargetTopic] = useState(''),
    [error, setError] = useState('')
  const topics = [...new Set([...company.topics, ...company.questions.map((q) => q.topic)])],
    questions = company.questions.filter((q) => !topic || q.topic === topic)
  function add() {
    setDraft({
      id: crypto.randomUUID(),
      topic: topic || topics[0] || 'General',
      question: '',
      answer: '',
    })
  }
  async function save() {
    if (!draft) return
    try {
      await mutate('question', draft)
      setDraft(null)
      setError('')
    } catch (e) {
      setError(messageOf(e))
    }
  }
  return (
    <>
      <div className="company-tab-actions">
        {company.admin && (
          <Button onClick={add}>
            <CompanyIcon name="plus" />
            Add Question
          </Button>
        )}
      </div>
      <div className="company-page">
        <header className="company-page-heading">
          <h1>Quick guide</h1>
          <p>Help members find answers to everyday questions.</p>
        </header>
        {!company.questions.length && !topics.length ? (
          <EmptyCompany
            title="No questions yet"
            description="Add answers to common questions and organize them by topic."
          >
            {company.admin && (
              <div className="company-empty-actions">
                <Button onClick={add}>Add question</Button>
                <Button
                  className="secondary"
                  onClick={() => {
                    setName('')
                    setTopicAction('add')
                  }}
                >
                  Add Topic
                </Button>
              </div>
            )}
          </EmptyCompany>
        ) : (
          <div className="company-guide-layout">
            <nav aria-label="Guide topics">
              <h3>
                Topics
                {company.admin && (
                  <button
                    className="icon-button"
                    aria-label="Add Topic"
                    onClick={() => {
                      setName('')
                      setTopicAction('add')
                    }}
                  >
                    <CompanyIcon name="plus" />
                  </button>
                )}
              </h3>
              {['', ...topics].map((t) => (
                <button
                  key={t}
                  aria-current={t === topic ? 'page' : undefined}
                  onClick={() => setTopic(t)}
                >
                  <span>{t || 'All topics'}</span>
                  <small>{company.questions.filter((q) => !t || q.topic === t).length}</small>
                </button>
              ))}
            </nav>
            <section>
              <header className="company-guide-section-heading">{topic || 'All Topics'}</header>
              <div className="company-guide-groups">
                {(topic ? [topic] : topics).map((group) => (
                  <section className="company-guide-group" key={group}>
                    <header>
                      <h3>{group}</h3>
                      {company.admin && (
                        <div>
                          <Button
                            className="secondary"
                            onClick={() =>
                              setDraft({
                                id: crypto.randomUUID(),
                                topic: group,
                                question: '',
                                answer: '',
                              })
                            }
                          >
                            Add Question
                          </Button>
                          <details className="company-menu">
                            <summary aria-label={`Actions for ${group}`}>
                              <CompanyIcon name="more" />
                            </summary>
                            <div>
                              <button
                                onClick={() => {
                                  setTargetTopic(group)
                                  setName(group)
                                  setTopicAction('rename')
                                }}
                              >
                                Rename topic
                              </button>
                              <button
                                className="danger"
                                onClick={() => {
                                  setTargetTopic(group)
                                  setTopicAction('delete')
                                }}
                              >
                                Delete topic
                              </button>
                            </div>
                          </details>
                        </div>
                      )}
                    </header>
                    <div className="company-questions">
                      {company.questions
                        .filter((q) => q.topic === group)
                        .map((q) => (
                          <div className="company-question" key={q.id}>
                            <details>
                              <summary>
                                <CompanyIcon name="right" />
                                {q.question}
                              </summary>
                              <p>{q.answer}</p>
                            </details>
                            {company.admin && (
                              <details className="company-menu">
                                <summary aria-label={`Actions for ${q.question}`}>
                                  <CompanyIcon name="more" />
                                </summary>
                                <div>
                                  <button onClick={() => setDraft(q)}>Edit</button>
                                  <button className="danger" onClick={() => setRemove(q)}>
                                    Delete question
                                  </button>
                                </div>
                              </details>
                            )}
                          </div>
                        ))}
                      {!company.questions.some((q) => q.topic === group) && (
                        <p className="company-guide-no-questions">
                          No questions in this topic yet.
                        </p>
                      )}
                    </div>
                  </section>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
      {draft && (
        <CompanyDialog
          title={
            company.questions.some((q) => q.id === draft.id) ? 'Edit question' : 'Add question'
          }
          onClose={() => {
            setDraft(null)
            setError('')
          }}
          busy={busy}
          footer={
            <>
              <Button className="secondary" onClick={() => setDraft(null)}>
                Cancel
              </Button>
              <Button busy={busy} onClick={() => void save()}>
                Save question
              </Button>
            </>
          }
        >
          <Notice>{error}</Notice>
          <div className="form-stack">
            <Field
              label="Question"
              value={draft.question}
              required
              maxLength={240}
              onChange={(e) => setDraft({ ...draft, question: e.target.value })}
            />
            <Field
              label="Topic"
              value={draft.topic}
              list="company-topics"
              required
              maxLength={160}
              onChange={(e) => setDraft({ ...draft, topic: e.target.value })}
            />
            <datalist id="company-topics">
              {topics.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </datalist>
            <label className="field">
              Answer
              <textarea
                rows={8}
                value={draft.answer}
                maxLength={10000}
                onChange={(e) => setDraft({ ...draft, answer: e.target.value })}
              />
            </label>
          </div>
        </CompanyDialog>
      )}
      {remove && (
        <CompanyDialog
          title="Delete question"
          description="This question and its answer will be removed from the quick guide."
          onClose={() => setRemove(null)}
          footer={
            <>
              <Button className="secondary" onClick={() => setRemove(null)}>
                Cancel
              </Button>
              <Button
                className="destructive"
                busy={busy}
                onClick={() =>
                  void mutate('question', remove, true)
                    .then(() => setRemove(null))
                    .catch((e) => setError(messageOf(e)))
                }
              >
                Delete question
              </Button>
            </>
          }
        >
          <Notice>{error}</Notice>
          <p>{remove.question}</p>
        </CompanyDialog>
      )}
      {topicAction && (
        <CompanyDialog
          title={
            topicAction === 'add'
              ? 'Add topic'
              : topicAction === 'rename'
                ? 'Rename topic'
                : 'Delete topic'
          }
          description={
            topicAction === 'delete'
              ? `This removes ${company.questions.filter((q) => q.topic === targetTopic).length} questions in this topic.`
              : undefined
          }
          onClose={() => setTopicAction(null)}
          footer={
            <>
              <Button className="secondary" onClick={() => setTopicAction(null)}>
                Cancel
              </Button>
              <Button
                busy={busy}
                className={topicAction === 'delete' ? 'destructive' : ''}
                onClick={() =>
                  void mutate(
                    'topic',
                    topicAction === 'add' ? name : targetTopic,
                    topicAction === 'delete',
                    topicAction === 'add' ? '' : name,
                  )
                    .then(() => {
                      setTopic(topicAction === 'delete' ? '' : name)
                      setTopicAction(null)
                    })
                    .catch((e) => setError(messageOf(e)))
                }
              >
                {topicAction === 'delete' ? 'Delete topic' : 'Save changes'}
              </Button>
            </>
          }
        >
          <Notice>{error}</Notice>
          {topicAction !== 'delete' && (
            <Field
              label="Topic name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </CompanyDialog>
      )}
    </>
  )
}
