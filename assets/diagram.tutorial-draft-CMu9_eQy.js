var e=`{
  "format": "zhezhi-tutorial-draft",
  "version": 1,
  "draft": {
    "id": "2ff0588d-d437-43fd-951c-8425e92ad1f2",
    "title": "从操作前 CP 计算折图",
    "steps": [
      {
        "workspaceId": "diagram",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "viewportId": "compare-before",
        "id": "6d3b3968-c847-41a3-9e43-44c598a96159",
        "name": "认识前后 CP",
        "enabled": true,
        "practice": "read-only",
        "allowSkip": false,
        "modules": [
          {
            "id": "501fc47a-ea86-4ef1-8469-114a3a87317c",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "操作前 CP 用来计算当前折图，操作后 CP 描述这一步之后的状态。接下来从操作前 CP 计算模型。",
              "layout": "bubble",
              "side": "right",
              "offset": 10,
              "maxWidth": 240,
              "fontSize": 14,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "manual"
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "viewportId": "compare-before",
        "id": "450f0584-30c0-4412-97c7-aaa3e2883344",
        "name": "选择操作前的区域",
        "enabled": true,
        "practice": "read-only",
        "allowSkip": false,
        "modules": [
          {
            "id": "0871ba0e-6949-46c7-b1b6-63444b86f04f",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "9d0e1575-a06e-42b2-8350-27e129efe0c4"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 2.5,
              "dash": false,
              "fill": false,
              "fillColor": "#00a69b",
              "fillOpacity": 0.2,
              "animation": "none",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4a6012da-c67e-498a-8b60-f9534731b184",
            "label": "选择检测",
            "enabled": true,
            "type": "core.selectionCheck",
            "version": 1,
            "targetIds": [
              "9d0e1575-a06e-42b2-8350-27e129efe0c4"
            ],
            "config": {
              "match": "exact",
              "quantity": 0,
              "ordered": false,
              "errorText": "请核对所选对象及顺序"
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "4a6012da-c67e-498a-8b60-f9534731b184"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "viewportId": "compare-before",
        "id": "99c02f9e-d174-470a-858a-0b76eb629e11",
        "name": "计算当前折图",
        "enabled": true,
        "practice": "read-only",
        "allowSkip": false,
        "modules": [
          {
            "id": "5973da95-f077-4ed7-88ee-6c30457f26a7",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "在右侧操作前 CP 面板点击计算折图，等待平折模型与纸层计算成功。",
              "layout": "bubble",
              "side": "right",
              "offset": 10,
              "maxWidth": 240,
              "fontSize": 14,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "bd8bd373-57f2-4497-9fbe-d44bfedc75a8",
            "label": "折图计算检测",
            "enabled": true,
            "type": "core.solvedCP",
            "version": 1,
            "targetIds": [],
            "config": {
              "phase": "before",
              "errorText": "请从指定 CP 成功计算折图"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "907c3371-365e-460a-b0d1-7451471b697c",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "需要操作前 CP 的成功计算结果。",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "bd8bd373-57f2-4497-9fbe-d44bfedc75a8"
          }
        }
      }
    ],
    "targets": [
      {
        "id": "9d0e1575-a06e-42b2-8350-27e129efe0c4",
        "documentRef": "86644c37-28fe-4826-a20f-e464b1ac0894",
        "businessStepId": "e79640bd-d44e-4d02-b5a6-157f5bdd1b2e",
        "stateId": "810d3519-4e75-4fef-9e9f-2fc7bafa5464",
        "phase": "before",
        "viewportId": "compare-before",
        "workspaceId": "diagram",
        "kind": "material-face",
        "locator": {
          "materialId": "[\\"[\\\\\\"704b4bc7-d56c-416e-a87f-1013ee4fc540\\\\\\",\\\\\\"967aa5d2-de39-4d88-907a-bc5448ec6236\\\\\\",\\\\\\"eea6a920-7033-4e97-8017-5d1280cf16a6\\\\\\",\\\\\\"f3f50472-01fe-4bb7-ae9d-dbef65151463\\\\\\"]\\"]",
          "outerSignature": "0,0;0,100000000;100000000,100000000;100000000,0",
          "holeSignatures": [],
          "sourceIds": [
            "704b4bc7-d56c-416e-a87f-1013ee4fc540",
            "967aa5d2-de39-4d88-907a-bc5448ec6236",
            "eea6a920-7033-4e97-8017-5d1280cf16a6",
            "f3f50472-01fe-4bb7-ae9d-dbef65151463"
          ]
        }
      }
    ],
    "names": {
      "9d0e1575-a06e-42b2-8350-27e129efe0c4": "操作前材料面"
    },
    "workspaceDependencies": []
  }
}`;export{e as default};