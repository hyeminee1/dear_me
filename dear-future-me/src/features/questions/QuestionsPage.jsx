import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

const questionPrompts = [
  '요즘도 이 일을 좋아하고 있니?',
  '최근에 가장 많이 웃었던 순간은 언제였어?',
  '지금의 내가 바라던 모습에 조금 가까워졌니?',
  '요즘 너를 가장 설레게 하는 것은 뭐야?',
  '힘들었던 시기를 지나온 너에게 해주고 싶은 말은?',
]

function QuestionsPage() {
  const navigate = useNavigate()
  const [question, setQuestion] = useState('')

  function continueToCapsule(event) {
    event.preventDefault()
    const trimmedQuestion = question.trim()
    if (!trimmedQuestion) return

    navigate('/capsules/new', {
      state: { initialQuestion: trimmedQuestion },
    })
  }

  return (
    <section className="question-page" aria-labelledby="question-page-title">
      <header className="question-page-heading">
        <p className="eyebrow"><span aria-hidden="true">✦</span> A QUESTION FOR YOUR FUTURE SELF</p>
        <h1 id="question-page-title">미래의 나에게 질문하기</h1>
        <p>
          지금 궁금한 마음을 질문으로 남겨보세요.
          <br className="desktop-break" />
          타임캡슐에 담아두면, 다시 만나는 날 그 답을 생각해볼 수 있어요.
        </p>
      </header>

      <form className="question-compose-card" onSubmit={continueToCapsule}>
        <label className="form-field" htmlFor="future-question">
          <span>미래의 나에게 묻고 싶은 것</span>
          <textarea
            id="future-question"
            maxLength={500}
            placeholder="예: 지금도 그때의 꿈을 향해 한 걸음씩 가고 있니?"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            required
          />
          <span className="field-hint">{question.length} / 500자</span>
        </label>

        <div className="question-prompt-area">
          <h2>어떤 질문을 남겨볼까요?</h2>
          <div className="question-prompt-list">
            {questionPrompts.map((prompt) => (
              <button
                className="question-prompt"
                key={prompt}
                type="button"
                onClick={() => setQuestion(prompt)}
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        <div className="question-compose-footer">
          <p>다음 화면에서 편지와 개봉 날짜를 정하면 질문이 함께 봉인됩니다.</p>
          <button className="primary-link question-continue" type="submit" disabled={!question.trim()}>
            타임캡슐에 질문 담기 <span aria-hidden="true">→</span>
          </button>
        </div>
      </form>

      <p className="question-page-note">
        질문은 편지와 함께 안전하게 보관되며, 타임캡슐을 열기 전에는 확인할 수 없습니다.
      </p>
      <Link className="secondary-link question-back-link" to="/capsules">나의 타임캡슐 보기</Link>
    </section>
  )
}

export default QuestionsPage
